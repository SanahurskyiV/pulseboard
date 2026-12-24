import { cn } from 'cn';
import { Kanban, Plus, Table2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Message } from '@/components/states';
import { Button } from '@/components/ui/button';
import { canWrite, useCurrentWorkspace } from '@/features/workspaces/workspace-context';
import { useMembers, useProjects } from '@/features/workspaces/workspace-queries';
import { FilterBar } from './filter-bar';
import { TaskBoard } from './task-board';
import { TaskDialog } from './task-dialog';
import { readFilters, withParams } from './task-filters';
import { TaskTable } from './task-table';

export function TasksPage() {
  const workspace = useCurrentWorkspace();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const projects = useProjects(workspace.id);
  const members = useMembers(workspace.id);
  const openTask = params.get('task');

  const change = (changes: Record<string, string | readonly string[]>) =>
    setParams((current) => withParams(current, changes), { replace: true });

  const goToPage = (page: number) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(page));
      return next;
    });

  /** The open task is in the URL too, so it can be linked to and Back closes it. */
  const setOpenTask = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('task', id);
        else next.delete('task');
        return next;
      },
      { replace: id === null },
    );

  const names = {
    projects: new Map(projects.data?.map(({ id, name }) => [id, name])),
    members: new Map(members.data?.map(({ userId, name }) => [userId, name])),
  };
  const view = { workspace, filters, names, onOpen: setOpenTask, onChange: change };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Tasks</h1>
        <div role="group" aria-label="View" className="bg-muted flex rounded-md p-0.5">
          {VIEWS.map(({ name, label, Icon }) => (
            <Button
              key={name}
              size="sm"
              variant="ghost"
              aria-pressed={filters.view === name}
              className={cn('h-8', filters.view === name && 'bg-card shadow-xs hover:bg-card')}
              onClick={() => change({ view: name })}
            >
              <Icon /> {label}
            </Button>
          ))}
        </div>
        {canWrite(workspace) && (
          <Button onClick={() => setOpenTask('new')} disabled={!projects.data?.length}>
            <Plus /> New task
          </Button>
        )}
      </div>

      {projects.data?.length === 0 ? (
        <Message
          title="No projects yet"
          text={
            canWrite(workspace)
              ? 'Every task belongs to a project, so start with one.'
              : 'Tasks will appear here once someone creates a project.'
          }
        >
          {canWrite(workspace) && (
            <Button asChild>
              <Link to="../settings">Create a project</Link>
            </Button>
          )}
        </Message>
      ) : (
        <>
          <FilterBar
            filters={filters}
            projects={projects.data ?? []}
            members={members.data ?? []}
            onChange={change}
          />
          {filters.view === 'board' ? (
            <TaskBoard {...view} />
          ) : (
            <TaskTable {...view} onPage={goToPage} />
          )}
        </>
      )}

      {openTask && (
        <TaskDialog
          key={openTask}
          taskId={openTask}
          workspace={workspace}
          projects={projects.data ?? []}
          members={members.data ?? []}
          onClose={() => setOpenTask(null)}
        />
      )}
    </div>
  );
}

const VIEWS = [
  { name: 'table', label: 'Table', Icon: Table2 },
  { name: 'board', label: 'Board', Icon: Kanban },
] as const;
