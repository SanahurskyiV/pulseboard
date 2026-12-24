import { JwtService } from '@nestjs/jwt';
import type { AuthResponseDto } from '../src/auth/dto/auth-response.dto.js';
import { PASSWORD, refreshCookie, setCookie, TestApp, type TestUser } from './test-app.js';

describe('Auth', () => {
  let app: TestApp;
  let user: TestUser;

  beforeAll(async () => {
    app = await TestApp.start();
    user = await app.register();
  });
  afterAll(() => app.close());

  const login = (email: string, password: string) =>
    app.http().post('/api/auth/login').send({ email, password });
  const refresh = (cookie: string) => app.http().post('/api/auth/refresh').set('Cookie', cookie);
  const me = (token: string) =>
    app.http().get('/api/auth/me').set('Authorization', `Bearer ${token}`);

  it('signs in with a protected cookie and never returns secrets', async () => {
    const res = await login(` ${user.email.toUpperCase()} `, PASSWORD).expect(200);

    expect(setCookie(res)).toMatch(/HttpOnly/);
    expect(setCookie(res)).toMatch(/SameSite=Strict/);
    expect(setCookie(res)).toMatch(/Path=\/api\/auth/);
    expect(Object.keys(res.body as object).sort()).toEqual(['accessToken', 'user']);
    expect((res.body as AuthResponseDto).user).toEqual({
      id: user.id,
      email: user.email,
      name: 'Test User',
    });
  });

  it('stores only hashes', async () => {
    const row = await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    const raw = user.cookie.split('=')[1]!;
    expect(await app.prisma.refreshToken.count({ where: { tokenHash: raw } })).toBe(0);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await login(user.email, 'wrong password').expect(401);
    const unknown = await login(app.newEmail(), PASSWORD).expect(401);
    const code = { code: 'INVALID_CREDENTIALS', message: 'Wrong email or password' };
    expect(wrong.body).toMatchObject(code);
    expect(unknown.body).toMatchObject(code);
  });

  it('lets only one of two simultaneous registrations take an email', async () => {
    const body = { email: app.newEmail(), name: 'Twin', password: PASSWORD };
    const results = await Promise.all([
      app.http().post('/api/auth/register').send(body),
      app.http().post('/api/auth/register').send(body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('requires a valid, unexpired access token', async () => {
    await me(user.token).expect(200);
    await app.http().get('/api/auth/me').expect(401);
    await me('garbage').expect(401);

    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET });
    await me(jwt.sign({ sub: user.id }, { expiresIn: -1 })).expect(401);
    await me(jwt.sign({ sub: user.id }, { secret: 'x'.repeat(32) })).expect(401);
  });

  it('rotates the refresh token', async () => {
    const first = refreshCookie(await login(user.email, PASSWORD));
    const res = await refresh(first).expect(200);
    const second = refreshCookie(res);

    expect(second).not.toBe(first);
    await me((res.body as AuthResponseDto).accessToken).expect(200);
    await refresh(second).expect(200);
  });

  it('revokes the whole session when a used token comes back', async () => {
    const stolen = refreshCookie(await login(user.email, PASSWORD));
    const other = refreshCookie(await login(user.email, PASSWORD));
    const current = refreshCookie(await refresh(stolen).expect(200));

    await refresh(stolen).expect(401);
    await refresh(current).expect(401); // the newest token died with the session
    await refresh(other).expect(200); // another device is not affected
  });

  it('accepts a token once even when requests arrive together', async () => {
    const { cookie } = await app.register();
    const results = await Promise.all(Array.from({ length: 5 }, () => refresh(cookie)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it('rejects a refresh token past its expiry', async () => {
    const { id, cookie } = await app.register();
    await app.prisma.refreshToken.updateMany({
      where: { session: { userId: id } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await refresh(cookie).expect(401);
  });

  it('ends the session on logout', async () => {
    const { cookie } = await app.register();
    const res = await app.http().post('/api/auth/logout').set('Cookie', cookie).expect(204);
    expect(refreshCookie(res)).toBe('pb_refresh=');
    await refresh(cookie).expect(401);
    await app.http().post('/api/auth/logout').expect(204); // nothing to end is fine
  });

  it('signs out one device and leaves the others alone', async () => {
    const phone = await app.register();
    const login = await app
      .http()
      .post('/api/auth/login')
      .send({ email: phone.email, password: PASSWORD })
      .expect(200);

    await app.http().post('/api/auth/logout').set('Cookie', phone.cookie).expect(204);

    await app.http().post('/api/auth/refresh').set('Cookie', phone.cookie).expect(401);
    await app.http().post('/api/auth/refresh').set('Cookie', refreshCookie(login)).expect(200);
  });

  it('slows down password guessing', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await login(user.email, 'guess')).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
