import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenToWorkspace, type RealtimeHandlers } from './realtime';
import { refreshSession } from './session';

/** Stands in for socket.io-client. `active` is false after the server itself closed the socket. */
const socket = vi.hoisted(() => {
  const listeners = new Map<string, (...args: never[]) => void>();
  return {
    active: true,
    joinAllowed: true,
    on: (name: string, listener: (...args: never[]) => void) => listeners.set(name, listener),
    fire: (name: string, ...args: unknown[]) => listeners.get(name)?.(...(args as never[])),
    emit: (_name: string, _body: unknown, ack: (result: { ok: boolean }) => void) =>
      ack({ ok: socket.joinAllowed }),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
});
vi.mock('socket.io-client', () => ({ io: () => socket }));
vi.mock('./session', () => ({ getAccessToken: () => 'token', refreshSession: vi.fn() }));

const refresh = vi.mocked(refreshSession);
let handlers: RealtimeHandlers;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  refresh.mockReset().mockResolvedValue('fresh-token');
  Object.assign(socket, { active: true, joinAllowed: true });
  handlers = {
    onTaskSaved: vi.fn(),
    onTaskDeleted: vi.fn(),
    onWorkspaceChanged: vi.fn(),
    onJoined: vi.fn(),
    onRefused: vi.fn(),
    onOnlineChange: vi.fn(),
  };
  stop = listenToWorkspace('ws', handlers);
  socket.connect.mockClear();
});

describe('listenToWorkspace', () => {
  it('asks for a refetch after every join, because missed events are not replayed', () => {
    socket.fire('connect');
    socket.fire('disconnect');
    socket.fire('connect');
    expect(handlers.onJoined).toHaveBeenCalledTimes(2);
  });

  it('gets a new token before reconnecting when the server closed the socket', async () => {
    socket.active = false;
    socket.fire('disconnect');
    expect(socket.connect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it('leaves network failures to socket.io', async () => {
    socket.fire('disconnect');
    socket.fire('connect_error');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('waits longer after each failure', async () => {
    refresh.mockRejectedValue(new Error('server is down'));
    socket.active = false;
    socket.fire('disconnect'); // attempts at 0, 1, 3 and 7 seconds
    await vi.advanceTimersByTimeAsync(7_500);
    expect(refresh).toHaveBeenCalledTimes(4);
  });

  it('does nothing after it is stopped or the user signed out', async () => {
    socket.active = false;
    refresh.mockResolvedValue(null);
    socket.fire('disconnect');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(socket.connect).not.toHaveBeenCalled();

    refresh.mockClear().mockRejectedValue(new Error('server is down'));
    socket.fire('disconnect');
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
