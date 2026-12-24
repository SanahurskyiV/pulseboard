import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm, type FieldPath, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { ConfirmButton } from '@/components/confirm-button';
import { FormField } from '@/components/form-field';
import { ErrorState, FormError, Message, PageLoader } from '@/components/states';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { canWrite } from '@/features/workspaces/workspace-context';
import { ApiError, errorMessage, isApiError } from '@/lib/api-error';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type Member,
  type Project,
  type Task,
  type Workspace,
} from '@/lib/api-types';
import { formatDay, PRIORITY_LABELS, STATUS_LABELS } from '@/lib/format';
import { useSession } from '@/lib/session';
import {
  useCreateTask,
  useDeleteTask,
  useTask,
  useUpdateTask,
  type TaskInput,
} from './task-queries';

/** Form controls hold strings, so "nothing" is '' here and null in the API. */
const schema = z.object({
  projectId: z.string().min(1, 'Choose a project'),
  title: z.string().trim().min(1, 'Enter a title').max(200, 'At most 200 characters'),
  description: z.string().max(5000, 'At most 5,000 characters'),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  assigneeId: z.string(),
  dueDate: z.string(),
});
type Values = z.infer<typeof schema>;

const toInput = (values: Values): TaskInput => ({
  ...values,
  description: values.description || null,
  assigneeId: values.assigneeId || null,
  dueDate: values.dueDate || null,
});

const toValues = (task: Task): Values => ({
  projectId: task.projectId,
  title: task.title,
  description: task.description ?? '',
  status: task.status,
  priority: task.priority,
  assigneeId: task.assigneeId ?? '',
  dueDate: task.dueDate ?? '',
});

interface Props {
  taskId: string;
  workspace: Workspace;
  projects: Project[];
  members: Member[];
  onClose: () => void;
}

export function TaskDialog(props: Props) {
  const isNew = props.taskId === 'new';
  // Losing a half-written task to a stray click outside would hurt. Escape and × still close.
  const [dirty, setDirty] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
        aria-describedby={undefined}
        onInteractOutside={(event) => dirty && event.preventDefault()}
        onChange={() => setDirty(true)}
      >
        {isNew ? <NewTask {...props} /> : <ExistingTask {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function NewTask({ workspace, projects, members, onClose }: Props) {
  const create = useCreateTask(workspace.id);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      projectId: projects[0]?.id ?? '',
      title: '',
      description: '',
      status: 'TODO',
      priority: 'MEDIUM',
      assigneeId: '',
      dueDate: '',
    },
  });

  const submit = form.handleSubmit((values) =>
    create.mutate(toInput(values), {
      onSuccess: () => {
        toast.success('Task created');
        onClose();
      },
      onError: (error) => showError(form, error),
    }),
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>New task</DialogTitle>
      </DialogHeader>
      <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
        <TaskFields form={form} projects={projects} members={members} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            Create task
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function ExistingTask(props: Props) {
  const { data: task, error, refetch } = useTask(props.workspace.id, props.taskId);

  if (task && !isApiError(error, 'NOT_FOUND')) return <EditTask {...props} task={task} />;

  let content: ReactNode = <PageLoader />;
  if (isApiError(error, 'NOT_FOUND')) {
    content = <Message title="Nothing here" text="Someone may have deleted this task." />;
  } else if (error instanceof ApiError && error.status === 400) {
    content = <Message title="Nothing here" text="The link to this task is broken." />;
  } else if (error) {
    content = <ErrorState error={error} onRetry={() => void refetch()} />;
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Task</DialogTitle>
      </DialogHeader>
      {content}
    </>
  );
}

function EditTask({ workspace, projects, members, onClose, task }: Props & { task: Task }) {
  const session = useSession();
  const update = useUpdateTask(workspace.id, task.id);
  const remove = useDeleteTask(workspace.id, task.id);
  const [openedVersion] = useState(task.version);

  /**
   * `task` comes from the query cache, so when a colleague saves it, a socket event changes it here.
   * `values` + keepDirtyValues merge that into the form: untouched fields follow the server, and
   * what the user is typing stays.
   */
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: toValues(task),
    resetOptions: { keepDirtyValues: true },
  });
  const { dirtyFields, isDirty } = form.formState;

  const userId = session.status === 'signed-in' ? session.user.id : null;
  const mayDelete =
    workspace.role === 'OWNER' || (canWrite(workspace) && task.createdById === userId);

  const submit = form.handleSubmit((values) => {
    // Only what was edited. Sending every field would overwrite a colleague's change to another one.
    const { projectId: _, ...input } = toInput(values);
    const changes = Object.fromEntries(
      Object.entries(input).filter(([field]) => field in dirtyFields),
    );
    update.mutate(
      { ...changes, version: task.version },
      {
        onSuccess: () => {
          toast.success('Task saved');
          onClose();
        },
        onError: (error) => showError(form, error),
      },
    );
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{canWrite(workspace) ? 'Edit task' : 'Task'}</DialogTitle>
        <DialogDescription>
          Created {formatDay(task.createdAt, { year: true })}
          {task.completedAt && `, completed ${formatDay(task.completedAt, { year: true })}`}
        </DialogDescription>
      </DialogHeader>
      {task.version > openedVersion && (
        <p role="status" className="bg-accent rounded-md px-3 py-2 text-sm">
          This task was changed while you had it open. You see the latest version
          {isDirty && ', with your unsaved edits kept'}.
        </p>
      )}
      <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
        <fieldset
          disabled={!canWrite(workspace)}
          // Viewers come here to read, so keep the text at full contrast.
          className="contents [&_:disabled]:opacity-100 [&_[data-slot=native-select-wrapper]]:opacity-100"
        >
          <TaskFields form={form} projects={projects} members={members} projectLocked />
        </fieldset>
        <DialogFooter>
          {mayDelete && (
            <ConfirmButton
              variant="ghost"
              className="text-destructive sm:mr-auto"
              title="Delete this task?"
              description={`“${task.title}” will be deleted for everyone. This cannot be undone.`}
              confirmLabel="Delete task"
              disabled={remove.isPending}
              onConfirm={() => remove.mutate(undefined, { onSuccess: onClose })}
            >
              <Trash2 /> Delete
            </ConfirmButton>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            {canWrite(workspace) ? 'Cancel' : 'Close'}
          </Button>
          {canWrite(workspace) && (
            <Button type="submit" disabled={!isDirty || update.isPending}>
              Save
            </Button>
          )}
        </DialogFooter>
      </form>
    </>
  );
}

function TaskFields(props: {
  form: UseFormReturn<Values>;
  projects: Project[];
  members: Member[];
  projectLocked?: boolean;
}) {
  const { form, projects, members, projectLocked = false } = props;
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <>
      {errors.root && <FormError>{errors.root.message}</FormError>}
      <FormField label="Title" error={errors.title?.message}>
        {(control) => <Input {...control} {...register('title')} />}
      </FormField>
      <FormField label="Description" error={errors.description?.message}>
        {(control) => (
          <Textarea {...control} className="max-h-60 min-h-24" {...register('description')} />
        )}
      </FormField>
      <div className="grid gap-4 *:min-w-0 sm:grid-cols-2 [&_[data-slot=native-select-wrapper]]:w-full">
        <FormField
          label="Project"
          error={errors.projectId?.message}
          hint={projectLocked ? 'A task stays in its project' : undefined}
        >
          {(control) => (
            <NativeSelect {...control} {...register('projectId')} aria-disabled={projectLocked}>
              {projects
                .filter(({ id }) => !projectLocked || id === form.getValues('projectId'))
                .map(({ id, name }) => (
                  <NativeSelectOption key={id} value={id}>
                    {name}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Assignee" error={errors.assigneeId?.message}>
          {(control) => (
            <NativeSelect {...control} {...register('assigneeId')}>
              <NativeSelectOption value="">Unassigned</NativeSelectOption>
              {members.map(({ userId, name }) => (
                <NativeSelectOption key={userId} value={userId}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Status" error={errors.status?.message}>
          {(control) => (
            <NativeSelect {...control} {...register('status')}>
              {TASK_STATUSES.map((status) => (
                <NativeSelectOption key={status} value={status}>
                  {STATUS_LABELS[status]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Priority" error={errors.priority?.message}>
          {(control) => (
            <NativeSelect {...control} {...register('priority')}>
              {TASK_PRIORITIES.map((priority) => (
                <NativeSelectOption key={priority} value={priority}>
                  {PRIORITY_LABELS[priority]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Due date" error={errors.dueDate?.message}>
          {(control) => <Input {...control} type="date" {...register('dueDate')} />}
        </FormField>
      </div>
    </>
  );
}

/** Puts server-side validation next to its field, and everything else above the form. */
function showError(form: UseFormReturn<Values>, error: unknown): void {
  if (isApiError(error, 'STALE_VERSION')) {
    form.setError('root', {
      message:
        'Someone saved this task a moment before you. Their version is loaded and your edits are kept. Check them and save again.',
    });
    return;
  }
  const details = error instanceof ApiError ? error.details : [];
  for (const { field, errors } of details) {
    if (field in schema.shape) {
      form.setError(field as FieldPath<Values>, { message: errors.join('. ') });
    }
  }
  if (details.length === 0) form.setError('root', { message: errorMessage(error) });
}
