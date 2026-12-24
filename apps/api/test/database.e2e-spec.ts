import type { Prisma } from '../src/generated/prisma/client.js';
import { TestApp, type TestUser } from './test-app.js';

/**
 * Rules that hold even if a service has a bug or someone edits the data by hand. These tests go
 * around the services and write straight to the database.
 */
describe('Database guarantees', () => {
  let app: TestApp;
  let owner: TestUser;
  let outsider: TestUser;
  let base: Prisma.TaskUncheckedCreateInput;
  let foreignProjectId: string;

  beforeAll(async () => {
    app = await TestApp.start();
    owner = await app.register();
    outsider = await app.register();
    const workspaceId = await app.createWorkspace(owner);
    const otherWorkspaceId = await app.createWorkspace(outsider);
    const project = await app.prisma.project.create({ data: { workspaceId, name: 'Ours' } });
    const foreign = await app.prisma.project.create({
      data: { workspaceId: otherWorkspaceId, name: 'Theirs' },
    });
    foreignProjectId = foreign.id;
    base = { workspaceId, projectId: project.id, createdById: owner.id, title: 'T' };
  });
  afterAll(() => app.close());

  const create = (changes: Partial<Prisma.TaskUncheckedCreateInput> = {}) =>
    app.prisma.task.create({ data: { ...base, ...changes } });

  it('keeps status and completedAt consistent', async () => {
    const violation = /Task_completedAt_matches_status/;
    await expect(create({ status: 'DONE' })).rejects.toThrow(violation);
    await expect(create({ status: 'TODO', completedAt: new Date() })).rejects.toThrow(violation);
  });

  it('refuses a project or an assignee from another workspace', async () => {
    const foreignKey = { code: 'P2003' };
    await expect(create({ projectId: foreignProjectId })).rejects.toMatchObject(foreignKey);
    await expect(create({ assigneeId: outsider.id })).rejects.toMatchObject(foreignKey);
    await expect(create({ assigneeId: owner.id })).resolves.toMatchObject({ title: 'T' });
  });

  /**
   * Can only fail on a database whose time zone is not UTC. CI sets one for that reason. Reading
   * through Prisma would hide the error, because it shifts the value back.
   */
  it('stores the exact moment, whatever the time zone of the database', async () => {
    const completedAt = new Date('2026-07-01T12:00:00Z');
    const { id } = await create({ status: 'DONE', completedAt });
    const [row] = await app.prisma.$queryRaw<{ seconds: number }[]>`
      SELECT extract(epoch FROM "completedAt")::int AS seconds FROM "Task" WHERE id = ${id}::uuid`;
    expect(row?.seconds).toBe(completedAt.getTime() / 1000);
  });
});
