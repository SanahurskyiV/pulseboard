import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import {
  TASK_STATUSES,
  type Page,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/api-types';
import { keys } from '@/lib/query-keys';
import { pendingWrites, placeOnBoard, refreshTaskViews, storeTask } from './task-cache';

export interface TaskInput {
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
}

const tasksPath = (ws: string) => `/workspaces/${ws}/tasks`;

export function useTaskTable(ws: string, query: string) {
  return useQuery({
    queryKey: keys.taskTable(ws, query),
    queryFn: ({ signal }) => api<Page<Task>>(`${tasksPath(ws)}?${query}`, { signal }),
    // Keep the old rows on screen while the next page loads.
    placeholderData: keepPreviousData,
  });
}

export function useTaskBoard(ws: string, query: string) {
  return useQueries({
    queries: TASK_STATUSES.map((status) => ({
      queryKey: keys.taskColumn(ws, status, query),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api<Page<Task>>(`${tasksPath(ws)}?${query}&status=${status}`, { signal }),
      placeholderData: keepPreviousData,
    })),
  });
}

export function useTask(ws: string, id: string) {
  return useQuery({
    queryKey: keys.task(ws, id),
    queryFn: ({ signal }) => api<Task>(`${tasksPath(ws)}/${id}`, { signal }),
  });
}

/** What every write shares: afterwards, lists and analytics are refetched, even on failure. */
function useTaskWrite(ws: string) {
  const client = useQueryClient();
  return {
    client,
    shared: {
      mutationKey: keys.taskWrites(ws),
      onSettled: () => {
        // The write that is finishing still counts as pending here.
        if (pendingWrites(client, ws) === 1) refreshTaskViews(client, ws);
      },
    },
  };
}

export function useCreateTask(ws: string) {
  const { shared } = useTaskWrite(ws);
  return useMutation({
    ...shared,
    meta: { showsOwnErrors: true },
    mutationFn: (body: TaskInput) => api<Task>(tasksPath(ws), { method: 'POST', body }),
  });
}

export function useUpdateTask(ws: string, id: string) {
  const { client, shared } = useTaskWrite(ws);
  return useMutation({
    ...shared,
    meta: { showsOwnErrors: true },
    mutationFn: (body: Partial<Omit<TaskInput, 'projectId'>> & { version: number }) =>
      api<Task>(`${tasksPath(ws)}/${id}`, { method: 'PATCH', body }),
    onSuccess: (task) => storeTask(client, task),
    // Most likely 409: load the version we lost to.
    onError: () => client.invalidateQueries({ queryKey: keys.task(ws, id) }),
  });
}

export function useDeleteTask(ws: string, id: string) {
  const { client, shared } = useTaskWrite(ws);
  return useMutation({
    ...shared,
    mutationFn: () => api(`${tasksPath(ws)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.removeQueries({ queryKey: keys.task(ws, id) }),
  });
}

interface Move {
  task: Task;
  status: TaskStatus;
}

/** Moves a card at once and puts it back if the server refuses. */
export function useMoveTask(ws: string, boardQuery: string) {
  const { client, shared } = useTaskWrite(ws);
  return useMutation({
    ...shared,
    mutationFn: ({ task, status }: Move) =>
      api<Task>(`${tasksPath(ws)}/${task.id}`, {
        method: 'PATCH',
        body: { status, version: task.version },
      }),
    onMutate: async ({ task, status }) => {
      // A refetch already on its way would overwrite the move with the old state.
      await client.cancelQueries({ queryKey: keys.taskLists(ws) });
      placeOnBoard(client, boardQuery, { ...task, status });
    },
    onSuccess: (task) => {
      storeTask(client, task);
      placeOnBoard(client, boardQuery, task); // brings the new version for the next move
    },
    // Only this card goes back. Restoring a snapshot of the whole board would also undo other
    // moves made in the meantime.
    onError: (_error, { task }) => placeOnBoard(client, boardQuery, task),
  });
}

/** Cards being saved. Moving one again now would send the old version and get 409. */
export function useMovingTaskIds(ws: string): Set<string> {
  const ids = useMutationState({
    filters: { mutationKey: keys.taskWrites(ws), status: 'pending' },
    select: (mutation) => (mutation.state.variables as Partial<Move> | undefined)?.task?.id,
  });
  return new Set(ids.filter((id) => id !== undefined));
}
