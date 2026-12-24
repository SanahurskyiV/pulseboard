import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { listenToWorkspace } from '@/lib/realtime';
import { keys } from '@/lib/query-keys';
import { pendingWrites, refreshTaskViews, storeTask } from '@/features/tasks/task-cache';

/** Someone dragging ten cards should cause one refetch, not ten. */
const REFRESH_DELAY = 200;

/**
 * Keeps the query cache in step with the server. Events only say what is out of date; the data
 * itself comes over REST, which stays the single source of truth.
 */
export function useWorkspaceRealtime(workspaceId: string): boolean {
  const client = useQueryClient();
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        if (pendingWrites(client, workspaceId) === 0) refreshTaskViews(client, workspaceId);
      }, REFRESH_DELAY);
    };
    const refreshAll = () => {
      void client.invalidateQueries({ queryKey: keys.workspaces });
      void client.invalidateQueries({ queryKey: keys.workspace(workspaceId) });
    };

    const stop = listenToWorkspace(workspaceId, {
      onTaskSaved: (task) => {
        storeTask(client, task);
        refreshSoon();
      },
      onTaskDeleted: (taskId) => {
        // If the task is open, the refetch gets 404 and the dialog says so.
        void client.invalidateQueries({ queryKey: keys.task(workspaceId, taskId) });
        refreshSoon();
      },
      onWorkspaceChanged: refreshAll,
      // Events are not replayed. Whatever happened before we joined, only a refetch can tell.
      onJoined: refreshAll,
      onRefused: refreshAll,
      onOnlineChange: setOnline,
    });

    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [client, workspaceId]);

  return online;
}
