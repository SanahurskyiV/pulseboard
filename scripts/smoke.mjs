// Checks a running, seeded PulseBoard from the outside, through nginx, as a browser sees it.
// Usage: node scripts/smoke.mjs [http://localhost:8080]
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const base = process.argv[2] ?? 'http://localhost:8080';
const workspace = '/api/workspaces/01900000-0000-7000-8000-000000000001';

const get = (path, headers) => fetch(base + path, { headers });
const post = (path, body, headers) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

async function step(name, check) {
  try {
    await check();
    console.log(`ok   ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}\n     ${error.message}`);
    process.exit(1);
  }
}

let html;
let auth;
let cookie;

await step('API and database are up', async () => {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const response = await get('/api/health').catch(() => null);
    if (response?.ok) return;
    assert.ok(Date.now() < deadline, `not healthy after 60 s (last status: ${response?.status})`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
});

await step('page is served with a content security policy and is never cached', async () => {
  const response = await get('/');
  html = await response.text();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.equal(response.headers.get('cache-control'), 'no-cache');
});

await step('script is served as a script and cached for good', async () => {
  const response = await get(html.match(/src="(\/assets\/[^"]+\.js)"/)[1]);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /javascript/);
  assert.match(response.headers.get('cache-control'), /immutable/);
});

await step('client-side routes get the page, missing assets get 404', async () => {
  assert.equal(await (await get('/w/anything/tasks')).text(), html);
  assert.equal((await get('/assets/missing.js')).status, 404);
});

await step('Swagger UI opens and is not blocked by the policy of the page', async () => {
  const response = await get('/api/docs');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-security-policy'), null);
});

await step('sign-in returns a token and a protected cookie', async () => {
  const response = await post('/api/auth/login', {
    email: 'owner@example.com',
    password: 'Demo1234!',
  });
  assert.equal(response.status, 200, 'is the database seeded?');
  auth = { Authorization: `Bearer ${(await response.json()).accessToken}` };
  const setCookie = response.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  cookie = setCookie.split(';')[0];
});

await step('refresh cookie works once', async () => {
  assert.equal((await post('/api/auth/refresh', {}, { Cookie: cookie })).status, 200);
  assert.equal((await post('/api/auth/refresh', {}, { Cookie: cookie })).status, 401);
});

await step('a created task arrives over WebSocket', async () => {
  const projects = await (await get(`${workspace}/projects`, auth)).json();
  const socket = io(base, {
    auth: { token: auth.Authorization.replace('Bearer ', '') },
    transports: ['websocket'],
    reconnection: false,
    timeout: 5000,
  });
  try {
    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    const joined = await socket
      .timeout(5000)
      .emitWithAck('workspace:join', { workspaceId: workspace.split('/').at(-1) });
    assert.deepEqual(joined, { ok: true });

    const event = new Promise((resolve, reject) => {
      socket.on('task.created', resolve);
      setTimeout(() => reject(new Error('no event within 5 s')), 5000).unref();
    });
    const body = { projectId: projects.data[0].id, title: 'Smoke test' };
    const created = await (await post(`${workspace}/tasks`, body, auth)).json();
    assert.equal((await event).id, created.id);

    const url = `${base}${workspace}/tasks/${created.id}`;
    assert.equal((await fetch(url, { method: 'DELETE', headers: auth })).status, 204);
  } finally {
    socket.disconnect();
  }
});

await step('invented client addresses do not get around the rate limit', async () => {
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    const body = { email: 'nobody@example.com', password: 'wrong' };
    const response = await post('/api/auth/login', body, { 'X-Forwarded-For': `203.0.113.${i}` });
    statuses.push(response.status);
  }
  assert.equal(statuses.at(-1), 429, `got ${statuses.join(', ')}`);
});
