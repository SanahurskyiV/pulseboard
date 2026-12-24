import { io, type Socket } from 'socket.io-client';
import type { Task } from './api-types';
import { getAccessToken, refreshSession } from './session';

/** Mirrors ServerEvents in the API's realtime.gateway.ts. */
interface ServerEvents {
  'task.created': (task: Task) => void;
  'task.updated': (task: Task) => void;
  'task.deleted': (task: { id: string; workspaceId: string }) => void;
  'workspace.changed': (event: { workspaceId: string }) => void;
}

interface ClientEvents {
  'workspace:join': (body: { workspaceId: string }, ack: (result: { ok: boolean }) => void) => void;
}

export interface RealtimeHandlers {
  onTaskSaved: (task: Task) => void;
  onTaskDeleted: (taskId: string) => void;
  onWorkspaceChanged: () => void;
  /** Joined, for the first time or again. Events sent before this moment are lost. */
  onJoined: () => void;
  onRefused: () => void;
  onOnlineChange: (online: boolean) => void;
}

const MAX_RETRY_DELAY = 30_000;

/** Listens to one workspace until the returned function is called. */
export function listenToWorkspace(workspaceId: string, on: RealtimeHandlers): () => void {
  const socket: Socket<ServerEvents, ClientEvents> = io({
    autoConnect: false,
    transports: ['websocket'],
    // A function, so each reconnect sends the current token, not the first one.
    auth: (send) => send({ token: getAccessToken() }),
  });
  let stopped = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  socket.on('connect', () => {
    failures = 0;
    socket.emit('workspace:join', { workspaceId }, ({ ok }) => {
      if (stopped) return;
      on.onOnlineChange(ok);
      if (ok) on.onJoined();
      else on.onRefused();
    });
  });
  socket.on('task.created', on.onTaskSaved);
  socket.on('task.updated', on.onTaskSaved);
  socket.on('task.deleted', ({ id }) => on.onTaskDeleted(id));
  socket.on('workspace.changed', on.onWorkspaceChanged);

  // socket.io retries on its own after a network failure, but not after the server said no. It says
  // no when the access token expires, so get a new token first and then connect again.
  socket.on('disconnect', () => {
    if (stopped) return;
    on.onOnlineChange(false);
    if (!socket.active) void reconnectWithFreshToken();
  });
  socket.on('connect_error', () => {
    if (!stopped && !socket.active) retryLater();
  });

  async function reconnectWithFreshToken(): Promise<void> {
    try {
      const token = await refreshSession();
      if (token && !stopped) socket.connect();
    } catch {
      retryLater();
    }
  }

  function retryLater(): void {
    if (stopped) return;
    const delay = Math.min(1000 * 2 ** failures++, MAX_RETRY_DELAY);
    retry = setTimeout(() => void reconnectWithFreshToken(), delay);
  }

  socket.connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    socket.disconnect();
  };
}
