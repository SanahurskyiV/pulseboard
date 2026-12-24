import type { QueryClient } from '@tanstack/react-query';
import { TASK_PRIORITIES, TASK_STATUSES, type Page, type Task } from '@/lib/api-types';
import { keys } from '@/lib/query-keys';

/**
 * Puts a fresh task into its detail entry, if someone has opened it. Socket events and responses
 * can arrive out of order, so an older version never replaces a newer one.
 */
export function storeTask(client: QueryClient, task: Task): void {
  client.setQueryData<Task>(keys.task(task.workspaceId, task.id), (known) =>
    known && known.version < task.version ? task : known,
  );
}

/**
 * Lists are refetched, not patched: the server filters, sorts and splits them into pages, so the
 * client cannot tell where a changed task belongs, or whether it belongs there at all.
 */
export function refreshTaskViews(client: QueryClient, workspaceId: string): void {
  void client.invalidateQueries({ queryKey: keys.taskLists(workspaceId) });
  void client.invalidateQueries({ queryKey: keys.analytics(workspaceId) });
}

/**
 * While this user's own change is on its way, a refetch could bring back the old state and the card
 * would jump. So whoever wants a refresh waits: the last write to finish does it for everyone.
 */
export function pendingWrites(client: QueryClient, workspaceId: string): number {
  return client.isMutating({ mutationKey: keys.taskWrites(workspaceId) });
}

/** Shows a task in the board column of its status, and in no other. */
export function placeOnBoard(client: QueryClient, boardQuery: string, task: Task): void {
  for (const status of TASK_STATUSES) {
    client.setQueryData<Page<Task>>(
      keys.taskColumn(task.workspaceId, status, boardQuery),
      (column) => {
        if (!column) return column;
        const rest = column.data.filter(({ id }) => id !== task.id);
        const removed = column.data.length - rest.length;
        const belongs = status === task.status;
        if (!belongs && removed === 0) return column;

        const total = column.meta.total - removed + (belongs ? 1 : 0);
        return {
          data: belongs ? [...rest, task].sort(mostUrgentFirst) : rest,
          meta: { ...column.meta, total },
        };
      },
    );
  }
}

/** The same order the API uses for sortBy=priority&order=desc. */
function mostUrgentFirst(a: Task, b: Task): number {
  const byPriority = TASK_PRIORITIES.indexOf(b.priority) - TASK_PRIORITIES.indexOf(a.priority);
  return byPriority || (a.id < b.id ? 1 : -1);
}
