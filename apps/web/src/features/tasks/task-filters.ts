import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/api-types';

export const SORT_FIELDS = ['createdAt', 'dueDate', 'priority', 'title'] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const PAGE_SIZE = 20;
export const UNASSIGNED = 'none';

export interface TaskFilters {
  view: 'table' | 'board';
  search: string;
  status: TaskStatus[];
  priority: TaskPriority[];
  assigneeId: string;
  projectId: string;
  sortBy: SortField;
  order: 'asc' | 'desc';
  page: number;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The URL is the only place filters are stored, so Back, reload and a shared link all work.
 * Anyone can edit a URL: whatever does not make sense falls back to the default.
 */
export function readFilters(params: URLSearchParams): TaskFilters {
  const assigneeId = params.get('assignee') ?? '';
  const projectId = params.get('project') ?? '';
  const sortBy = SORT_FIELDS.find((field) => field === params.get('sort')) ?? 'createdAt';
  const page = Number(params.get('page'));

  return {
    view: params.get('view') === 'board' ? 'board' : 'table',
    search: (params.get('search') ?? '').slice(0, 100),
    status: TASK_STATUSES.filter((status) => params.getAll('status').includes(status)),
    priority: TASK_PRIORITIES.filter((priority) => params.getAll('priority').includes(priority)),
    assigneeId: assigneeId === UNASSIGNED || UUID.test(assigneeId) ? assigneeId : '',
    projectId: UUID.test(projectId) ? projectId : '',
    sortBy,
    order: params.get('order') === 'asc' ? 'asc' : 'desc',
    page: Number.isInteger(page) && page > 0 && page < 1_000_000 ? page : 1,
  };
}

/** Changes some URL parameters and goes back to page 1: the old page number no longer fits. */
export function withParams(
  current: URLSearchParams,
  changes: Record<string, string | readonly string[]>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete('page');
  for (const [name, value] of Object.entries(changes)) {
    next.delete(name);
    for (const item of [value].flat()) if (item) next.append(name, item);
  }
  return next;
}

export function toTableQuery(filters: TaskFilters): string {
  const query = commonQuery(filters);
  filters.status.forEach((status) => query.append('status', status));
  query.set('sortBy', filters.sortBy);
  query.set('order', filters.order);
  query.set('page', String(filters.page));
  query.set('limit', String(PAGE_SIZE));
  return query.toString();
}

/** The board shows every status, one per column, most urgent first. */
export function toBoardQuery(filters: TaskFilters): string {
  const query = commonQuery(filters);
  query.set('sortBy', 'priority');
  query.set('order', 'desc');
  query.set('limit', '50');
  return query.toString();
}

function commonQuery(filters: TaskFilters): URLSearchParams {
  const query = new URLSearchParams();
  if (filters.search.trim()) query.set('search', filters.search.trim());
  filters.priority.forEach((priority) => query.append('priority', priority));
  if (filters.assigneeId) query.set('assigneeId', filters.assigneeId);
  if (filters.projectId) query.set('projectId', filters.projectId);
  return query;
}
