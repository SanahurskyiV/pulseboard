import type { TaskStatus } from './api-types';

/**
 * Keys form a tree, and invalidating a key also invalidates everything below it:
 *
 *   workspaces / list
 *   workspaces / :id / members | projects | analytics / ...
 *   workspaces / :id / tasks / list / table | column / ...
 *   workspaces / :id / tasks / detail / :taskId
 */
export const keys = {
  workspaces: ['workspaces', 'list'] as const,
  workspace: (ws: string) => ['workspaces', ws] as const,
  members: (ws: string) => ['workspaces', ws, 'members'] as const,
  projects: (ws: string) => ['workspaces', ws, 'projects'] as const,

  analytics: (ws: string) => ['workspaces', ws, 'analytics'] as const,
  summary: (ws: string) => [...keys.analytics(ws), 'summary'] as const,
  trend: (ws: string, weeks: number) => [...keys.analytics(ws), 'trend', weeks] as const,

  taskLists: (ws: string) => ['workspaces', ws, 'tasks', 'list'] as const,
  taskTable: (ws: string, query: string) => [...keys.taskLists(ws), 'table', query] as const,
  taskColumn: (ws: string, status: TaskStatus, query: string) =>
    [...keys.taskLists(ws), 'column', status, query] as const,
  task: (ws: string, id: string) => ['workspaces', ws, 'tasks', 'detail', id] as const,

  /** Mutation key shared by everything that writes tasks. */
  taskWrites: (ws: string) => ['write-task', ws] as const,
};
