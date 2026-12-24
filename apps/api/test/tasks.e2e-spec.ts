import type { ErrorResponseDto } from '../src/common/error-response.dto.js';
import type { ProjectDto, ProjectPageDto } from '../src/projects/dto/project.dto.js';
import type { TaskDto, TaskPageDto } from '../src/tasks/dto/task.dto.js';
import { TestApp, type TestUser } from './test-app.js';

describe('Projects and tasks', () => {
  let app: TestApp;
  let owner: TestUser;
  let member: TestUser;
  let viewer: TestUser;
  let outsider: TestUser;
  let ws: string;
  let foreignWs: string;
  let projectId: string;
  let foreignProjectId: string;

  const as: TestApp['as'] = (...args) => app.as(...args);
  const codeOf = (res: { body: unknown }) => (res.body as ErrorResponseDto).code;

  const addProject = async (user: TestUser, workspaceId: string, name: string) =>
    ((await as(user, 'post', `/${workspaceId}/projects`, { name }).expect(201)).body as ProjectDto)
      .id;
  const addTask = async (body: object = {}, user = member) =>
    (await as(user, 'post', `/${ws}/tasks`, { projectId, title: 'Task', ...body }).expect(201))
      .body as TaskDto;
  const patch = (task: TaskDto, body: object, user = member) =>
    as(user, 'patch', `/${ws}/tasks/${task.id}`, { version: task.version, ...body });

  beforeAll(async () => {
    app = await TestApp.start();
    owner = await app.register();
    member = await app.register();
    viewer = await app.register();
    outsider = await app.register();
    ws = await app.createWorkspace(owner, [
      [member, 'MEMBER'],
      [viewer, 'VIEWER'],
    ]);
    foreignWs = await app.createWorkspace(outsider);
    projectId = await addProject(member, ws, 'Main');
    foreignProjectId = await addProject(outsider, foreignWs, 'Main'); // same name, other workspace
  });
  afterAll(() => app.close());

  describe('projects', () => {
    it('follows the role table', async () => {
      const name = { name: 'Nope' };
      await as(viewer, 'post', `/${ws}/projects`, name).expect(403);
      await as(viewer, 'get', `/${ws}/projects/${projectId}`).expect(200);
      await as(member, 'delete', `/${ws}/projects/${projectId}`).expect(403);
    });

    it('rejects a duplicate name on create and update', async () => {
      expect(codeOf(await as(owner, 'post', `/${ws}/projects`, { name: 'Main' }).expect(409))).toBe(
        'PROJECT_NAME_TAKEN',
      );
      const other = await addProject(owner, ws, 'Other');
      await as(owner, 'patch', `/${ws}/projects/${other}`, { name: 'Main' }).expect(409);
      await as(owner, 'patch', `/${ws}/projects/${other}`, { name: null }).expect(400);
      await as(owner, 'patch', `/${ws}/projects/${other}`, { description: 'x' }).expect(200);
    });

    it('treats % in a search as a character', async () => {
      await addProject(owner, ws, 'Reach 50% share');
      const search = async (text: string) => {
        const path = `/${ws}/projects?search=${encodeURIComponent(text)}`;
        return ((await as(owner, 'get', path).expect(200)).body as ProjectPageDto).meta.total;
      };
      expect(await search('50%')).toBe(1);
      expect(await search('%')).toBe(1);
      expect(await search('_')).toBe(0);
    });

    it('deletes a project with its tasks', async () => {
      const doomed = await addProject(owner, ws, 'Doomed');
      const task = await addTask({ projectId: doomed });
      await as(owner, 'delete', `/${ws}/projects/${doomed}`).expect(204);
      await as(owner, 'get', `/${ws}/tasks/${task.id}`).expect(404);
    });
  });

  describe('access', () => {
    it('lets members create tasks and viewers only read', async () => {
      const task = await addTask();
      expect(task).toMatchObject({ createdById: member.id, status: 'TODO', version: 1 });

      const body = { projectId, title: 'X' };
      expect(codeOf(await as(viewer, 'post', `/${ws}/tasks`, body).expect(403))).toBe('FORBIDDEN');
      await patch(task, { title: 'X' }, viewer).expect(403);
      await as(viewer, 'get', `/${ws}/tasks/${task.id}`).expect(200);
      await as(outsider, 'post', `/${ws}/tasks`, body).expect(404);
    });

    it('does not reach into another workspace by id', async () => {
      const task = await addTask();
      const path = `/${foreignWs}/tasks/${task.id}`;
      await as(outsider, 'get', path).expect(404);
      await as(outsider, 'patch', path, { version: 1, title: 'Hacked' }).expect(404);
      await as(outsider, 'delete', path).expect(404);
      await as(outsider, 'delete', `/${foreignWs}/projects/${projectId}`).expect(404);
    });

    it('lets members delete only their own tasks', async () => {
      const byOwner = await addTask({}, owner);
      const byMember = await addTask({}, member);
      await as(member, 'delete', `/${ws}/tasks/${byOwner.id}`).expect(403);
      await as(member, 'delete', `/${ws}/tasks/${byMember.id}`).expect(204);
      await as(owner, 'delete', `/${ws}/tasks/${byOwner.id}`).expect(204);
    });
  });

  describe('writing', () => {
    it('rejects a project or assignee from outside the workspace', async () => {
      const create = (body: object) =>
        as(member, 'post', `/${ws}/tasks`, { projectId, title: 'X', ...body }).expect(400);
      expect(codeOf(await create({ projectId: foreignProjectId }))).toBe('PROJECT_NOT_FOUND');
      expect(codeOf(await create({ assigneeId: outsider.id }))).toBe('ASSIGNEE_NOT_MEMBER');
      const task = await addTask();
      const res = await patch(task, { assigneeId: outsider.id }).expect(400);
      expect(codeOf(res)).toBe('ASSIGNEE_NOT_MEMBER');
    });

    it.each([
      { title: null },
      { title: '  ' },
      { status: null },
      { status: 'LATER' },
      { dueDate: '2027-02-30' },
      { dueDate: '2027-02-03T10:00:00Z' },
      { createdById: '00000000-0000-7000-8000-000000000000' },
    ])('rejects %j', async (body) => {
      const task = await addTask();
      expect(codeOf(await patch(task, body).expect(400))).toBe('VALIDATION_FAILED');
    });

    it('changes only the fields it is given, and null clears', async () => {
      const task = await addTask({ dueDate: '2027-01-15', assigneeId: viewer.id });
      expect(task.dueDate).toBe('2027-01-15');

      const renamed = (await patch(task, { title: 'New' }).expect(200)).body as TaskDto;
      expect(renamed).toMatchObject({ dueDate: '2027-01-15', assigneeId: viewer.id, version: 2 });

      const cleared = await patch(renamed, { dueDate: null, assigneeId: null }).expect(200);
      expect(cleared.body).toMatchObject({ title: 'New', dueDate: null, assigneeId: null });
    });

    it('keeps completedAt in step with the status', async () => {
      const created = await addTask({ status: 'DONE' });
      expect(created.completedAt).not.toBeNull();

      const edited = (await patch(created, { status: 'DONE', title: 'E' })).body as TaskDto;
      expect(edited.completedAt).toBe(created.completedAt); // still the original moment

      const reopened = (await patch(edited, { status: 'TODO' })).body as TaskDto;
      expect(reopened.completedAt).toBeNull();
      const done = (await patch(reopened, { status: 'DONE' })).body as TaskDto;
      expect(done.completedAt).not.toBeNull();
    });

    it('refuses a stale version', async () => {
      const task = await addTask();
      await patch(task, { title: 'First' }).expect(200);
      expect(codeOf(await patch(task, { title: 'Second' }).expect(409))).toBe('STALE_VERSION');
    });

    it('lets exactly one of several simultaneous edits win', async () => {
      const task = await addTask();
      // Holding the row lock lets every request read version 1, then queue up at its UPDATE.
      // Without this the requests may run one after another and prove nothing.
      const edits = await app.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM "Task" WHERE "id" = ${task.id}::uuid FOR UPDATE`;
        const pending = Promise.all(
          [1, 2, 3, 4, 5].map((n) => patch(task, { title: `Edit ${n}` })),
        );
        await new Promise((resolve) => setTimeout(resolve, 500));
        return { pending }; // wrapped, so the transaction does not wait for it
      });
      const results = await edits.pending;
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    });
  });

  describe('listing', () => {
    let listProject: string;
    const list = async (query: string) =>
      (await as(viewer, 'get', `/${ws}/tasks?projectId=${listProject}&${query}`).expect(200))
        .body as TaskPageDto;
    const titles = async (query: string) => (await list(query)).data.map((t) => t.title);

    beforeAll(async () => {
      listProject = await addProject(owner, ws, 'Listing');
      const base = { projectId: listProject };
      await addTask({ ...base, title: 'A', priority: 'LOW', dueDate: '2027-03-01' });
      await addTask({ ...base, title: 'B', priority: 'URGENT', assigneeId: owner.id });
      await addTask({ ...base, title: 'C', priority: 'HIGH', status: 'DONE' });
      await addTask({ ...base, title: 'D', priority: 'MEDIUM', dueDate: '2027-01-01' });
      await addTask({ ...base, title: 'E', priority: 'LOW', description: 'about Safari' });
    });

    it('filters, combining filters with AND', async () => {
      expect(await titles('status=DONE')).toEqual(['C']);
      expect(await titles('priority=LOW&priority=URGENT&sortBy=title&order=asc')).toEqual([
        'A',
        'B',
        'E',
      ]);
      expect(await titles(`assigneeId=${owner.id}`)).toEqual(['B']);
      expect(await titles('assigneeId=none&priority=HIGH')).toEqual(['C']);
      expect(await titles('search=safari')).toEqual(['E']);
    });

    it('sorts by meaning, with missing dates last', async () => {
      expect((await titles('sortBy=priority&order=desc')).slice(0, 3)).toEqual(['B', 'C', 'D']);
      expect((await titles('sortBy=dueDate&order=asc')).slice(0, 2)).toEqual(['D', 'A']);
      expect((await titles('sortBy=dueDate&order=desc')).slice(0, 2)).toEqual(['A', 'D']);
    });

    it('pages through equal sort keys in a fixed order', async () => {
      const tied = await addProject(owner, ws, 'Tied');
      await app.prisma.task.createMany({
        data: Array.from({ length: 30 }, () => ({
          workspaceId: ws,
          projectId: tied,
          createdById: owner.id,
          title: 'Same',
        })),
      });

      const seen: string[] = [];
      for (const page of [1, 2, 3, 4, 5]) {
        const path = `/${ws}/tasks?projectId=${tied}&sortBy=priority&limit=7&page=${page}`;
        const { data, meta } = (await as(viewer, 'get', path).expect(200)).body as TaskPageDto;
        expect(meta).toEqual({ page, limit: 7, total: 30, totalPages: 5 });
        seen.push(...data.map((t) => t.id));
      }
      expect(new Set(seen).size).toBe(30);
      expect(seen).toEqual([...seen].sort().reverse());
      expect((await list('page=99')).data).toEqual([]);
    });

    it.each(['limit=101', 'page=0', 'sortBy=passwordHash', 'status=NOPE', 'assigneeId=me', 'x=1'])(
      'rejects ?%s',
      (query) => as(viewer, 'get', `/${ws}/tasks?${query}`).expect(400),
    );
  });
});
