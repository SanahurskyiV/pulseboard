import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:db-password@localhost:5432/app',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('fills in defaults, the safe one for cookies', () => {
    expect(validateEnv(valid)).toMatchObject({ PORT: 3000, COOKIE_SECURE: true });
    expect(validateEnv({ ...valid, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false);
  });

  it('names what is wrong without printing the values', () => {
    const start = () =>
      validateEnv({ DATABASE_URL: 'mysql://user:db-password@x', JWT_ACCESS_SECRET: 'too-short' });
    expect(start).toThrow(/DATABASE_URL[\s\S]*JWT_ACCESS_SECRET/);
    expect(start).not.toThrow(/db-password|too-short/);
  });

  it.each([{ PORT: '99999' }, { PORT: 'abc' }, { COOKIE_SECURE: 'yes' }])('rejects %j', (bad) =>
    expect(() => validateEnv({ ...valid, ...bad })).toThrow('Invalid environment'),
  );
});
