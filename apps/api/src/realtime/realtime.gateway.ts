import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import { AccessTokenService, type AccessTokenInfo } from '../auth/access-token.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TaskDto } from '../tasks/dto/task.dto.js';

/** Events the server sends. The front-end mirrors this list. */
export interface ServerEvents {
  'task.created': (task: TaskDto) => void;
  'task.updated': (task: TaskDto) => void;
  'task.deleted': (task: { id: string; workspaceId: string }) => void;
  /** Projects, members or the workspace itself changed: refetch what you show. */
  'workspace.changed': (event: { workspaceId: string }) => void;
}

type AppSocket = Socket<DefaultEventsMap, ServerEvents, DefaultEventsMap, AccessTokenInfo>;
type AppServer = Server<DefaultEventsMap, ServerEvents, DefaultEventsMap, AccessTokenInfo>;

const workspaceRoom = (id: string) => `workspace:${id}`;
const userRoom = (id: string) => `user:${id}`;

/**
 * Tells members of a workspace that something changed. Clients never write through it: writes go
 * over REST, where the guards and validation are. Call it only after the transaction commits.
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit<AppServer>, OnGatewayConnection<AppSocket> {
  @WebSocketServer()
  private readonly server: AppServer;

  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly prisma: PrismaService,
  ) {}

  /** Rejects the handshake itself, so an anonymous socket never gets connected. */
  afterInit(server: AppServer): void {
    server.use((socket, next) => {
      const { token } = socket.handshake.auth as { token?: unknown };
      void this.accessTokens.verify(typeof token === 'string' ? token : '').then((session) => {
        if (!session) return next(new Error('UNAUTHORIZED'));
        socket.data = session;
        next();
      });
    });
  }

  async handleConnection(socket: AppSocket): Promise<void> {
    const { userId, expiresAt } = socket.data;
    // A socket must not outlive its token, or signing out would never reach it.
    const timer = setTimeout(() => socket.disconnect(true), expiresAt.getTime() - Date.now());
    socket.on('disconnect', () => clearTimeout(timer));
    await socket.join(userRoom(userId));
  }

  @SubscribeMessage('workspace:join')
  async join(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: boolean }> {
    const workspaceId = readWorkspaceId(body);
    if (!workspaceId || !(await this.isMember(workspaceId, socket))) return { ok: false };

    await socket.join(workspaceRoom(workspaceId));
    // The member may have been removed between the check and the join.
    if (!(await this.isMember(workspaceId, socket))) {
      await socket.leave(workspaceRoom(workspaceId));
      return { ok: false };
    }
    return { ok: true };
  }

  @SubscribeMessage('workspace:leave')
  async leave(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: boolean }> {
    const workspaceId = readWorkspaceId(body);
    if (workspaceId) await socket.leave(workspaceRoom(workspaceId));
    return { ok: workspaceId !== null };
  }

  taskCreated(task: TaskDto): void {
    this.server.to(workspaceRoom(task.workspaceId)).emit('task.created', task);
  }

  taskUpdated(task: TaskDto): void {
    this.server.to(workspaceRoom(task.workspaceId)).emit('task.updated', task);
  }

  taskDeleted(workspaceId: string, id: string): void {
    this.server.to(workspaceRoom(workspaceId)).emit('task.deleted', { id, workspaceId });
  }

  workspaceChanged(workspaceId: string): void {
    this.server.to(workspaceRoom(workspaceId)).emit('workspace.changed', { workspaceId });
  }

  /** Stops events to every device of a removed member. */
  removeMember(workspaceId: string, userId: string): void {
    this.server.in(userRoom(userId)).socketsLeave(workspaceRoom(workspaceId));
  }

  closeWorkspace(workspaceId: string): void {
    this.server.socketsLeave(workspaceRoom(workspaceId));
  }

  private async isMember(workspaceId: string, socket: AppSocket): Promise<boolean> {
    const { userId } = socket.data;
    const count = await this.prisma.membership.count({ where: { workspaceId, userId } });
    return count > 0;
  }
}

function readWorkspaceId(body: unknown): string | null {
  const id = (body as { workspaceId?: unknown } | null | undefined)?.workspaceId;
  return isUUID(id) ? (id as string) : null;
}
