import { cn } from 'cn';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { Logo } from '@/components/logo';
import { ErrorState, Message, PageLoader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Workspace } from '@/lib/api-types';
import { ROLE_LABELS } from '@/lib/format';
import { CreateWorkspaceForm } from './create-workspace-form';
import { useWorkspaceRealtime } from './use-workspace-realtime';
import { UserMenu } from './user-menu';
import { useWorkspaces } from './workspace-queries';

const PAGES = [
  { path: 'tasks', label: 'Tasks' },
  { path: 'analytics', label: 'Analytics' },
  { path: 'settings', label: 'Settings' },
];

export function WorkspaceLayout() {
  const { workspaceId } = useParams();
  const { data, error, refetch } = useWorkspaces();
  const workspace = data?.find(({ id }) => id === workspaceId);

  if (workspace) return <OpenWorkspace key={workspace.id} workspace={workspace} all={data ?? []} />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <PageLoader />;
  return (
    <Message
      title="This workspace is not available"
      text="It was deleted, or you are not a member of it."
    >
      <Button asChild>
        <Link to="/">Go to my workspaces</Link>
      </Button>
    </Message>
  );
}

function OpenWorkspace({ workspace, all }: { workspace: Workspace; all: Workspace[] }) {
  const online = useWorkspaceRealtime(workspace.id);

  return (
    <div className="min-h-dvh">
      <header className="bg-card sticky top-0 z-10 border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4">
          <div className="flex h-14 min-w-0 flex-1 items-center gap-3 md:flex-none">
            <Link to="/" aria-label="PulseBoard" className="hidden lg:block">
              <Logo />
            </Link>
            <WorkspaceSwitcher current={workspace} all={all} />
          </div>
          <nav className="order-last flex w-full gap-1 md:order-none md:w-auto md:flex-1">
            {PAGES.map(({ path, label }) => (
              <NavLink
                key={path}
                to={path}
                className={({ isActive }) =>
                  cn(
                    'border-b-2 px-3 py-2 text-sm font-medium md:py-4',
                    isActive
                      ? 'border-primary'
                      : 'text-muted-foreground hover:text-foreground border-transparent',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <LiveStatus online={online} />
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 md:py-6">
        <Outlet context={workspace} />
      </main>
    </div>
  );
}

function LiveStatus({ online }: { online: boolean }) {
  return (
    <span
      role="status"
      className="text-muted-foreground flex items-center gap-2 text-sm"
      title={online ? 'Changes by others appear at once' : 'Changes by others will appear later'}
    >
      <span
        className={cn('size-2 rounded-full', online ? 'bg-[#0aac23]' : 'border-2 border-current')}
      />
      {online ? 'Live' : 'Connecting…'}
    </span>
  );
}

function WorkspaceSwitcher({ current, all }: { current: Workspace; all: Workspace[] }) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="max-w-56 min-w-0">
            <span className="truncate">{current.name}</span>
            <ChevronsUpDown className="opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {all.map((workspace) => (
            <DropdownMenuItem key={workspace.id} asChild>
              <Link to={`/w/${workspace.id}`}>
                <Check className={cn(workspace.id !== current.id && 'invisible')} />
                <span className="truncate">{workspace.name}</span>
                <span className="text-muted-foreground ml-auto text-xs">
                  {ROLE_LABELS[workspace.role]}
                </span>
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus /> New workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>New workspace</DialogTitle>
          </DialogHeader>
          <CreateWorkspaceForm onDone={() => setCreating(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
