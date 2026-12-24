import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: 'u1', email: 'a@example.com', name: 'A' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** A server whose access token `valid` can expire, and which hands out a new one on refresh. */
function fakeServer() {
  const server = { valid: 'token-0', refreshes: 0, refreshStatus: 200 };
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    await Promise.resolve();
    if (url === '/api/auth/refresh') {
      if (server.refreshStatus !== 200) return json(server.refreshStatus, { code: 'X' });
      server.valid = `token-${++server.refreshes}`;
      return json(200, { accessToken: server.valid, user });
    }
    const token = new Headers(init.headers).get('Authorization');
    return token === `Bearer ${server.valid}` ? json(200, { ok: true }) : json(401, {});
  });
  vi.stubGlobal('fetch', fetch);
  return server;
}

let server: ReturnType<typeof fakeServer>;
let session: typeof import('./session');
let client: typeof import('./api-client');

beforeEach(async () => {
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage() {}
    },
  );
  server = fakeServer();
  vi.resetModules(); // the session lives in module variables
  session = await import('./session');
  client = await import('./api-client');
  await session.restoreSession();
});
afterEach(() => vi.unstubAllGlobals());

describe('session', () => {
  it('renews an expired token once for many simultaneous requests', async () => {
    expect(server.refreshes).toBe(1);
    server.valid = 'expired-on-the-server';

    const results = await Promise.all(['/a', '/b', '/c', '/d'].map((path) => client.api(path)));

    expect(results).toEqual(Array(4).fill({ ok: true }));
    // Two refreshes with the same cookie would make the API revoke the session.
    expect(server.refreshes).toBe(2);
  });

  it('signs out when the refresh token is refused', async () => {
    server.valid = 'expired-on-the-server';
    server.refreshStatus = 401;

    await expect(client.api('/a')).rejects.toMatchObject({ status: 401 });
    expect(session.getSession()).toEqual({ status: 'signed-out' });
    expect(session.getAccessToken()).toBeNull();
  });

  it('stays signed in when the server is down', async () => {
    server.valid = 'expired-on-the-server';
    server.refreshStatus = 502;

    await expect(client.api('/a')).rejects.toMatchObject({ status: 502 });
    expect(session.getSession()).toEqual({ status: 'signed-in', user });
  });
});
