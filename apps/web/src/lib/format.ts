import type { Role, TaskPriority, TaskStatus } from './api-types';

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

const dayFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dayYearFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * '2027-01-15' is parsed as midnight UTC. Printed in local time it would become 14 January
 * anywhere west of Greenwich, so it is printed in UTC as well.
 */
export function formatDay(day: string, { year = false } = {}): string {
  return (year ? dayYearFormat : dayFormat).format(new Date(day));
}

/** Same rule as the "overdue" number in the API, which also counts days in UTC. */
export function isOverdue(task: { dueDate: string | null; status: TaskStatus }): boolean {
  const today = new Date().toISOString().slice(0, 10);
  return task.dueDate !== null && task.status !== 'DONE' && task.dueDate < today;
}
