import { cn } from 'cn';
import { CalendarClock, ChevronsUp, ChevronDown, ChevronUp, Equal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Task, TaskPriority, TaskStatus, Workspace } from '@/lib/api-types';
import { formatDay, isOverdue, PRIORITY_LABELS, STATUS_LABELS } from '@/lib/format';
import type { TaskFilters } from './task-filters';

/** What the table and the board both need. */
export interface TaskViewProps {
  workspace: Workspace;
  filters: TaskFilters;
  names: { projects: Map<string, string>; members: Map<string, string> };
  onOpen: (taskId: string) => void;
  onChange: (changes: Record<string, string | readonly string[]>) => void;
}

const PRIORITY_ICONS = { LOW: ChevronDown, MEDIUM: Equal, HIGH: ChevronUp, URGENT: ChevronsUp };

export function Priority({ value }: { value: TaskPriority }) {
  const Icon = PRIORITY_ICONS[value];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon
        aria-hidden
        className={cn('size-4', value === 'URGENT' ? 'text-destructive' : 'text-muted-foreground')}
      />
      {PRIORITY_LABELS[value]}
    </span>
  );
}

const STATUS_STYLES: Record<TaskStatus, string> = {
  TODO: 'border-border text-foreground',
  IN_PROGRESS: 'bg-[#cce3fd] text-[#0e3d7e] dark:bg-[#0e3d7e] dark:text-[#cce3fd]',
  IN_REVIEW: 'bg-[#f7e3bd] text-[#5c3d00] dark:bg-[#5c3d00] dark:text-[#f7e3bd]',
  DONE: 'bg-[#cdeed2] text-[#07521a] dark:bg-[#07521a] dark:text-[#cdeed2]',
};

export function Status({ value }: { value: TaskStatus }) {
  return (
    <Badge variant="outline" className={cn('border-transparent', STATUS_STYLES[value])}>
      {STATUS_LABELS[value]}
    </Badge>
  );
}

export function DueDate({ task }: { task: Task }) {
  if (!task.dueDate) return null;
  if (!isOverdue(task)) return <span className="whitespace-nowrap">{formatDay(task.dueDate)}</span>;
  return (
    <span className="text-destructive inline-flex items-center gap-1 whitespace-nowrap">
      <CalendarClock aria-hidden className="size-3.5" />
      {formatDay(task.dueDate)}
      <span className="sr-only">, overdue</span>
    </span>
  );
}
