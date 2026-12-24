import { Controller, Param, Post } from '@nestjs/common';
import type { MemberDto, WorkspaceDto } from '../src/workspaces/dto/workspace.dto.js';
import { TestApp, type TestUser } from './test-app.js';

/** A write route whose author forgot @Roles(). */
@Controller('workspaces/:workspaceId/forgotten')
class ForgottenController {
  @Post()
  write(@Param('workspaceId') id: string): string {
    return id;
  }
}

describe('Workspaces and roles', () => {
  let app: TestApp;
  let owner: TestUser;
  let member: TestUser;
  let viewer: TestUser;
  let outsider: TestUser;
  let id: string;

  const as: TestApp['as'] = (...args) => app.as(...args);

  beforeAll(async () => {
    app = await TestApp.start([ForgottenController]);
    owner = await app.register();
    member = await app.register();
    viewer = await app.register();
    outsider = await app.register();

    id = await app.createWorkspace(owner, [
      [member, 'MEMBER'],
      [viewer, 'VIEWER'],
    ]);
  });
  afterAll(() => app.close());

  it('shows each user only their workspaces, with their role', async () => {
    const list = async (user: TestUser) =>
      ((await as(user, 'get', '').expect(200)).body as WorkspaceDto[]).map((w) => [w.id, w.role]);
    expect(await list(viewer)).toEqual([[id, 'VIEWER']]);
    expect(await list(outsider)).toEqual([]);
  });

  it('lets every member read', async () => {
    for (const user of [owner, member, viewer]) {
      const res = await as(user, 'get', `/${id}/members`).expect(200);
      expect(res.body).toHaveLength(3);
    }
  });

  it('lets only the owner write', async () => {
    for (const user of [member, viewer]) {
      await as(user, 'patch', `/${id}`, { name: 'Mine' }).expect(403);
      await as(user, 'delete', `/${id}`).expect(403);
      await as(user, 'patch', `/${id}/members/${user.id}`, { role: 'OWNER' }).expect(403);
    }
    await as(owner, 'patch', `/${id}`, { name: 'Renamed' }).expect(200);
  });

  it('hides the workspace from outsiders', async () => {
    await as(outsider, 'get', `/${id}`).expect(404);
    await as(outsider, 'delete', `/${id}`).expect(404);
    await as(outsider, 'get', '/not-a-uuid').expect(404);
    await app.http().get(`/api/workspaces/${id}`).expect(401);
  });

  it('refuses a write route without @Roles(), even for the owner', () =>
    as(owner, 'post', `/${id}/forgotten`).expect(403));

  it('explains why a member cannot be added', async () => {
    const add = (email: string) =>
      as(owner, 'post', `/${id}/members`, { email, role: 'MEMBER' }).then((r) => r.body as object);
    expect(await add(member.email)).toMatchObject({ statusCode: 409, code: 'ALREADY_MEMBER' });
    expect(await add(app.newEmail())).toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
  });

  it('keeps the last owner', async () => {
    const demote = await as(owner, 'patch', `/${id}/members/${owner.id}`, { role: 'VIEWER' });
    expect(demote.body).toMatchObject({ statusCode: 409, code: 'LAST_OWNER' });
    await as(owner, 'delete', `/${id}/members/${owner.id}`).expect(409);
  });

  it('keeps an owner when two owners demote each other at once', async () => {
    for (let round = 0; round < 10; round++) {
      const raceId = await app.createWorkspace(owner, [[member, 'OWNER']]);

      await Promise.all([
        as(owner, 'patch', `/${raceId}/members/${member.id}`, { role: 'VIEWER' }),
        as(member, 'patch', `/${raceId}/members/${owner.id}`, { role: 'VIEWER' }),
      ]);
      const owners = await app.prisma.membership.count({
        where: { workspaceId: raceId, role: 'OWNER' },
      });
      expect(owners).toBe(1);
    }
  });

  it('applies a role change at once, without a new token', async () => {
    const path = `/${id}/members/${member.id}`;
    await as(owner, 'patch', path, { role: 'OWNER' }).expect(200);
    await as(member, 'patch', `/${id}`, { name: 'By member' }).expect(200);
    await as(owner, 'patch', path, { role: 'MEMBER' }).expect(200);
    await as(member, 'patch', `/${id}`, { name: 'Again' }).expect(403);
  });

  it('unassigns tasks when removing a member', async () => {
    const project = await app.prisma.project.create({ data: { workspaceId: id, name: 'P' } });
    const task = await app.prisma.task.create({
      data: {
        workspaceId: id,
        projectId: project.id,
        createdById: member.id,
        assigneeId: member.id,
        title: 'T',
      },
    });

    await as(owner, 'delete', `/${id}/members/${member.id}`).expect(204);

    const after = await app.prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after).toMatchObject({ assigneeId: null, version: 2 });
    const members = (await as(owner, 'get', `/${id}/members`)).body as MemberDto[];
    expect(members.map((m) => m.userId)).not.toContain(member.id);
    await as(member, 'get', `/${id}`).expect(404);
  });

  it('deletes the workspace with everything in it', async () => {
    await as(owner, 'delete', `/${id}`).expect(204);
    await as(owner, 'get', `/${id}`).expect(404);
    expect(await app.prisma.task.count({ where: { workspaceId: id } })).toBe(0);
  });
});
