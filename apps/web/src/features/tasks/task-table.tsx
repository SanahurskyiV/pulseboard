import { cn } from 'cn';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { ErrorState, Message } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DueDate, Priority, Status, type TaskViewProps } from './task-bits';
import { toTableQuery, type SortField } from './task-filters';
import { useTaskTable } from './task-queries';

const COLUMNS: { label: string; sort?: SortField }[] = [
  { label: 'Title', sort: 'title' },
  { label: 'Status' },
  { label: 'Priority', sort: 'priority' },
  { label: 'Assignee' },
  { label: 'Project' },
  { label: 'Due', sort: 'dueDate' },
];

export function TaskTable(props: TaskViewProps & { onPage: (page: number) => void }) {
  const { workspace, filters, names, onOpen, onChange, onPage } = props;
  const { data, error, refetch, isPlaceholderData } = useTaskTable(
    workspace.id,
    toTableQuery(filters),
  );

  if (!data && error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const toggleSort = (field: SortField) => {
    const flipped = filters.order === 'asc' ? 'desc' : 'asc';
    // Urgent first and nearest date first are what people look for.
    const initial = field === 'priority' ? 'desc' : 'asc';
    onChange({ sort: field, order: filters.sortBy === field ? flipped : initial });
  };

  return (
    <div className={cn('grid gap-3 transition-opacity', isPlaceholderData && 'opacity-60')}>
      <div className="bg-card overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {COLUMNS.map(({ label, sort }) => {
                const sorted = sort !== undefined && filters.sortBy === sort;
                const Arrow = !sorted ? ArrowUpDown : filters.order === 'asc' ? ArrowUp : ArrowDown;
                return (
                  <TableHead
                    key={label}
                    aria-sort={
                      sorted ? (filters.order === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {sort ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-2.5"
                        onClick={() => toggleSort(sort)}
                      >
                        {label} <Arrow className={cn('size-3.5', !sorted && 'opacity-40')} />
                      </Button>
                    ) : (
                      label
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data &&
              Array.from({ length: 8 }, (_, row) => (
                <TableRow key={row}>
                  <TableCell colSpan={COLUMNS.length}>
                    <Skeleton className="h-6" />
                  </TableCell>
                </TableRow>
              ))}
            {data?.data.map((task) => (
              <TableRow key={task.id}>
                <TableCell className="max-w-96 min-w-52">
                  <button
                    type="button"
                    className="focus-visible:ring-ring block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2"
                    onClick={() => onOpen(task.id)}
                  >
                    {task.title}
                  </button>
                </TableCell>
                <TableCell>
                  <Status value={task.status} />
                </TableCell>
                <TableCell>
                  <Priority value={task.priority} />
                </TableCell>
                <TableCell className="max-w-44 truncate">
                  {task.assigneeId ? (
                    names.members.get(task.assigneeId)
                  ) : (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </TableCell>
                <TableCell className="max-w-48 truncate">
                  {names.projects.get(task.projectId)}
                </TableCell>
                <TableCell>
                  <DueDate task={task} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data?.data.length === 0 && (
          <Message
            title={data.meta.total > 0 ? 'This page is empty now' : 'No tasks found'}
            text={data.meta.total > 0 ? undefined : 'Try other filters, or create a task.'}
          >
            {data.meta.total > 0 && (
              <Button variant="outline" onClick={() => onPage(1)}>
                Go to the first page
              </Button>
            )}
          </Message>
        )}
      </div>

      {data && data.meta.total > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            {data.meta.total} {data.meta.total === 1 ? 'task' : 'tasks'}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={filters.page <= 1}
              onClick={() => onPage(filters.page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              Page {filters.page} of {data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={isPlaceholderData || filters.page >= data.meta.totalPages}
              onClick={() => onPage(filters.page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
