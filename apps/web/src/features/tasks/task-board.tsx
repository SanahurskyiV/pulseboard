import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { cn } from 'cn';
import { GripVertical } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { canWrite } from '@/features/workspaces/workspace-context';
import { TASK_STATUSES, type Page, type Task, type TaskStatus } from '@/lib/api-types';
import { STATUS_LABELS } from '@/lib/format';
import { DueDate, Priority, type TaskViewProps } from './task-bits';
import { toBoardQuery } from './task-filters';
import { useMoveTask, useMovingTaskIds, useTaskBoard } from './task-queries';

export function TaskBoard({ workspace, filters, names, onOpen, onChange }: TaskViewProps) {
  const query = toBoardQuery(filters);
  const columns = useTaskBoard(workspace.id, query);
  const move = useMoveTask(workspace.id, query);
  const moving = useMovingTaskIds(workspace.id);
  const [dragged, setDragged] = useState<Task | null>(null);
  const sensors = useSensors(
    // Without a distance every click would start a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press first, so that a swipe still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: nextColumn }),
  );

  const failed = columns.find(({ data, error }) => !data && error);
  if (failed) {
    const retry = () => columns.forEach((column) => void column.refetch());
    return <ErrorState error={failed.error} onRetry={retry} />;
  }

  const drop = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const task = active.data.current as Task;
    const status = over?.id as TaskStatus | undefined;
    if (status && status !== task.status) move.mutate({ task, status });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={columnUnderPointer}
      onDragStart={({ active }) => setDragged(active.data.current as Task)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={drop}
    >
      <div className="grid auto-cols-[minmax(16rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
        {TASK_STATUSES.map((status, index) => (
          <Column
            key={status}
            status={status}
            page={columns[index]?.data}
            stale={columns[index]?.isPlaceholderData ?? false}
            onShowAll={() => onChange({ view: 'table', status: [status] })}
          >
            {(task) => (
              <Card
                key={task.id}
                task={task}
                names={names}
                draggable={canWrite(workspace) && !moving.has(task.id)}
                onOpen={onOpen}
              />
            )}
          </Column>
        ))}
      </div>
      {/* The default animation flies back to the old place, but the card is already in the new one. */}
      <DragOverlay dropAnimation={null}>
        {dragged && <CardBody task={dragged} names={names} className="rotate-1 shadow-lg" />}
      </DragOverlay>
    </DndContext>
  );
}

function Column(props: {
  status: TaskStatus;
  page: Page<Task> | undefined;
  stale: boolean;
  onShowAll: () => void;
  children: (task: Task) => React.ReactNode;
}) {
  const { status, page, stale, onShowAll, children } = props;
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const hidden = page ? page.meta.total - page.data.length : 0;

  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABELS[status]}
      className={cn(
        'bg-muted flex min-h-64 flex-col rounded-lg p-2 transition',
        isOver && 'ring-ring ring-2',
        stale && 'opacity-60',
      )}
    >
      <h2 className="flex justify-between px-1 pt-1 pb-3 text-sm font-medium">
        {STATUS_LABELS[status]}
        <span className="text-muted-foreground font-normal">{page?.meta.total}</span>
      </h2>
      <ul className="grid gap-2">
        {page
          ? page.data.map(children)
          : Array.from({ length: 3 }, (_, card) => (
              <li key={card}>
                <Skeleton className="h-24" />
              </li>
            ))}
      </ul>
      {hidden > 0 && (
        <Button variant="link" size="sm" className="mt-1" onClick={onShowAll}>
          {hidden} more in the table
        </Button>
      )}
    </section>
  );
}

interface CardProps {
  task: Task;
  names: TaskViewProps['names'];
}

function Card(props: CardProps & { draggable: boolean; onOpen: (taskId: string) => void }) {
  const { task, names, draggable, onOpen } = props;
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: task.id,
    data: task,
    disabled: !draggable,
    attributes: { roleDescription: 'draggable task' },
  });

  return (
    // Mouse and touch can drag the whole card; the keyboard uses the handle.
    <li ref={setNodeRef} {...listeners} className={cn(isDragging && 'opacity-40')}>
      <CardBody
        task={task}
        names={names}
        className={cn(draggable && 'cursor-grab')}
        onOpen={() => onOpen(task.id)}
        handle={
          draggable && (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              aria-label={`Move “${task.title}”`}
              className="text-muted-foreground focus-visible:ring-ring -mr-1 h-fit cursor-grab rounded-sm p-0.5 outline-none focus-visible:ring-2"
            >
              <GripVertical className="size-4" />
            </button>
          )
        }
      />
    </li>
  );
}

function CardBody(
  props: CardProps & { className?: string; onOpen?: () => void; handle?: React.ReactNode },
) {
  const { task, names, className, onOpen, handle } = props;
  return (
    <div className={cn('bg-card grid gap-2 rounded-md border p-3 text-sm shadow-xs', className)}>
      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="focus-visible:ring-ring min-w-0 rounded-sm text-left font-medium break-words outline-none hover:underline focus-visible:ring-2"
        >
          {task.title}
        </button>
        {handle}
      </div>
      <div className="text-muted-foreground truncate">{names.projects.get(task.projectId)}</div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Priority value={task.priority} />
        <DueDate task={task} />
      </div>
      {task.assigneeId && (
        <div className="text-muted-foreground truncate">{names.members.get(task.assigneeId)}</div>
      )}
    </div>
  );
}

/** The column under the cursor. The keyboard has no cursor, so there the overlap decides. */
const columnUnderPointer: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

/** Left and right arrows jump a whole column instead of 25 pixels. */
const nextColumn: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.code];
  if (!step) return undefined;
  event.preventDefault();

  const task = context.active?.data.current as Task | undefined;
  const from = (context.over?.id as TaskStatus | undefined) ?? task?.status;
  const target = from && TASK_STATUSES[TASK_STATUSES.indexOf(from) + step];
  const rect = target && context.droppableRects.get(target);
  return rect ? { x: rect.left + 8, y: currentCoordinates.y } : undefined;
};
