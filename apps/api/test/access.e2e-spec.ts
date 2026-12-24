import { randomUUID } from 'node:crypto';
import type { OpenAPIObject } from '@nestjs/swagger';
import { TestApp, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'patch' | 'delete';
interface Route {
  method: Method;
  path: string;
}

/** The only routes that work without an access token. Adding one here is a deliberate decision. */
const PUBLIC = [
  'GET /api/health',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
];

/** What a MEMBER may change. Deleting a task has a finer rule, tested in tasks.e2e-spec.ts. */
const MEMBER_WRITES = [
  'POST /projects',
  'PATCH /projects/{projectId}',
  'POST /tasks',
  'PATCH /tasks/{taskId}',
  'DELETE /tasks/{taskId}',
];

const WORKSPACE = '/api/workspaces/{workspaceId}';

/**
 * Walks every route in the OpenAPI document, so a new route is checked without anyone remembering
 * to write a test for it.
 */
describe('Access to every route', () => {
  let app: TestApp;
  let owner: TestUser;
  let member: TestUser;
  let viewer: TestUser;
  let outsider: TestUser;
  let ws: string;
  let routes: Route[];

  beforeAll(async () => {
    app = await TestApp.start();
    [owner, member, viewer, outsider] = [
      await app.register(),
      await app.register(),
      await app.register(),
      await app.register(),
    ];
    ws = await app.createWorkspace(owner, [
      [member, 'MEMBER'],
      [viewer, 'VIEWER'],
    ]);
    const { paths } = (await app.http().get('/api/docs-json').expect(200)).body as OpenAPIObject;
    routes = Object.entries(paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => ({ method: method as Method, path })),
    );
  });
  afterAll(() => app.close());

  const nameOf = ({ method, path }: Route) => `${method.toUpperCase()} ${path}`;

  /** Ids other than the workspace are random: guards answer before anything is looked up. */
  const call = async ({ method, path }: Route, user?: TestUser): Promise<number> => {
    const url = path.replace('{workspaceId}', ws).replace(/\{\w+\}/g, () => randomUUID());
    const request = app.http()[method](url);
    if (user) request.set('Authorization', `Bearer ${user.token}`);
    return (await request.send({})).status;
  };

  const routesAnswering = async (status: number, among: Route[], user?: TestUser) => {
    const matching: string[] = [];
    for (const route of among)
      if ((await call(route, user)) === status) matching.push(nameOf(route));
    return matching;
  };

  const inWorkspace = () => routes.filter(({ path }) => path.startsWith(WORKSPACE));
  const writes = () => inWorkspace().filter(({ method }) => method !== 'get');

  it('needs a token everywhere except on the public routes', async () => {
    const closed = routes.map(nameOf).filter((name) => !PUBLIC.includes(name));
    expect(closed.length).toBeGreaterThan(20); // the document is not empty
    expect(
      await routesAnswering(
        401,
        routes.filter((r) => closed.includes(nameOf(r))),
      ),
    ).toEqual(closed);
  });

  it('answers 404 to outsiders on every workspace route', async () => {
    expect(await routesAnswering(404, inWorkspace(), outsider)).toEqual(inWorkspace().map(nameOf));
  });

  it('forbids every write to viewers', async () => {
    expect(await routesAnswering(403, writes(), viewer)).toEqual(writes().map(nameOf));
  });

  it('forbids members everything but work on projects and tasks', async () => {
    const ownerOnly = writes()
      .map(nameOf)
      .filter((name) => !MEMBER_WRITES.includes(name.replace(WORKSPACE, '')));
    expect(await routesAnswering(403, writes(), member)).toEqual(ownerOnly);
  });
});
