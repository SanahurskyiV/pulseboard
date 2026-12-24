import { jest } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import { io, type Socket } from 'socket.io-client';
import type { ProjectDto } from '../src/projects/dto/project.dto.js';
import type { TaskDto } from '../src/tasks/dto/task.dto.js';
import { TestApp, type TestUser } from './test-app.js';

/** A client that records every event, so tests can also prove that nothing arrived. */
class Client {
  readonly events: [string, { id?: string; version?: number }][] = [];
  constructor(readonly socket: Socket) {
    socket.onAny((name: string, payload: object) => this.events.push([name, payload]));
  }

  join(workspaceId: unknown): Promise<{ ok: boolean }> {
    return this.socket.timeout(2000).emitWithAck('workspace:join', { workspaceId }) as Promise<{
      ok: boolean;
    }>;
  }

  /** Waits until the event has arrived the given number of times and returns the last one. */
  async waitFor(name: string, times = 1): Promise<{ id?: string; version?: number }> {
    for (let i = 0; i < 200; i++) {
      const found = this.events.filter(([event]) => event === name)[times - 1];
      if (found) return found[1];
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`No ${name}; got ${this.events.map(([e]) => e).join(', ') || 'nothing'}`);
  }
}

describe('Real-time updates', () => {
  let app: TestApp;
  let url: string;
  let owner: TestUser;
  let viewer: TestUser;
  let outsider: TestUser;
  let ws: string;
  let projectId: string;
  const sockets: Socket[] = [];

  const connect = (token?: string) =>
    new Promise<Client>((resolve, reject) => {
      const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
      sockets.push(socket);
      const client = new Client(socket);
      socket.on('connect', () => resolve(client));
      socket.on('connect_error', reject);
    });

  beforeAll(async () => {
    app = await TestApp.start();
    url = await app.url();
    owner = await app.register();
    viewer = await app.register();
    outsider = await app.register();
  });
  beforeEach(async () => {
    ws = await app.createWorkspace(owner, [[viewer, 'VIEWER']]);
    const res = await app.as(owner, 'post', `/${ws}/projects`, { name: 'P' }).expect(201);
    projectId = (res.body as ProjectDto).id;
  });
  afterEach(() => sockets.splice(0).forEach((socket) => socket.disconnect()));
  afterAll(() => app.close());

  const createTask = async () =>
    (await app.as(owner, 'post', `/${ws}/tasks`, { projectId, title: 'T' }).expect(201))
      .body as TaskDto;

  it('refuses a connection without a valid token', async () => {
    await expect(connect()).rejects.toThrow('UNAUTHORIZED');
    await expect(connect('garbage')).rejects.toThrow('UNAUTHORIZED');
  });

  it('tells members about created, updated and deleted tasks', async () => {
    const client = await connect(viewer.token);
    expect(await client.join(ws)).toEqual({ ok: true });

    const task = await createTask();
    expect(await client.waitFor('task.created')).toEqual(task);

    const path = `/${ws}/tasks/${task.id}`;
    await app.as(owner, 'patch', path, { version: 1, status: 'DONE' }).expect(200);
    expect(await client.waitFor('task.updated')).toMatchObject({ id: task.id, version: 2 });

    await app.as(owner, 'delete', path).expect(204);
    expect(await client.waitFor('task.deleted')).toEqual({ id: task.id, workspaceId: ws });
  });

  it('sends nothing for a rejected change', async () => {
    const client = await connect(viewer.token);
    await client.join(ws);
    const task = await createTask();
    await app.as(owner, 'patch', `/${ws}/tasks/${task.id}`, { version: 9 }).expect(409);
    await app.as(owner, 'delete', `/${ws}/tasks/${task.id}`).expect(204);
    await client.waitFor('task.deleted');
    expect(client.events.map(([name]) => name)).toEqual(['task.created', 'task.deleted']);
  });

  it('keeps outsiders out of the room', async () => {
    const member = await connect(viewer.token);
    const stranger = await connect(outsider.token);
    await member.join(ws);
    expect(await stranger.join(ws)).toEqual({ ok: false });
    expect(await stranger.join("' OR 1=1")).toEqual({ ok: false });
    expect(await stranger.join(undefined)).toEqual({ ok: false });

    await createTask();
    await member.waitFor('task.created');
    expect(stranger.events).toEqual([]);
  });

  it('tells members to refetch when the workspace or a project changes', async () => {
    const client = await connect(viewer.token);
    await client.join(ws);

    const renamed = await app.as(owner, 'patch', `/${ws}`, { name: 'Renamed' }).expect(200);
    expect(renamed.body).toMatchObject({ name: 'Renamed', role: 'OWNER' });
    await app.as(owner, 'delete', `/${ws}/projects/${projectId}`).expect(204);
    await app.as(owner, 'delete', `/${ws}`).expect(204);

    await client.waitFor('workspace.changed', 3);
    expect(client.events).toEqual(Array(3).fill(['workspace.changed', { workspaceId: ws }]));
  });

  it('stops events after leaving', async () => {
    const leaving = await connect(viewer.token);
    const staying = await connect(owner.token);
    await leaving.join(ws);
    await staying.join(ws);
    await leaving.socket.timeout(2000).emitWithAck('workspace:leave', { workspaceId: ws });

    await createTask();
    await staying.waitFor('task.created');
    // Answered on the same connection, so anything sent before it has arrived by now.
    await leaving.join('not-an-id');
    expect(leaving.events).toEqual([]);
  });

  it('does not let in a member who is removed while joining', async () => {
    const joining = await connect(viewer.token);
    const staying = await connect(owner.token);
    await staying.join(ws);
    // A member at the first check, gone by the second one.
    const count = jest.spyOn(app.prisma.membership, 'count');
    count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect(await joining.join(ws)).toEqual({ ok: false });
    expect(count).toHaveBeenCalledTimes(2);
    count.mockRestore();

    await createTask();
    await staying.waitFor('task.created');
    await joining.join('not-an-id');
    expect(joining.events).toEqual([]);
  });

  it('cuts off a removed member at once', async () => {
    const removed = await connect(viewer.token);
    const staying = await connect(owner.token);
    await removed.join(ws);
    await staying.join(ws);

    await app.as(owner, 'delete', `/${ws}/members/${viewer.id}`).expect(204);
    await removed.waitFor('workspace.changed');
    await createTask();
    await staying.waitFor('task.created');

    expect(removed.events.map(([name]) => name)).toEqual(['workspace.changed']);
    expect(await removed.join(ws)).toEqual({ ok: false });
  });

  it('disconnects when the access token expires', async () => {
    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET });
    const { socket } = await connect(jwt.sign({ sub: viewer.id }, { expiresIn: 2 }));
    const reason = await new Promise((resolve) => socket.on('disconnect', resolve));
    expect(reason).toMatch(/io server disconnect|transport close/);
  });
});
