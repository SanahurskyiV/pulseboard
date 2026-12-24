import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmButton } from '@/components/confirm-button';
import { ErrorState, PageLoader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { canWrite, useCurrentWorkspace } from '@/features/workspaces/workspace-context';
import {
  useAddMember,
  useChangeRole,
  useCreateProject,
  useDeleteProject,
  useMembers,
  useProjects,
  useRemoveMember,
} from '@/features/workspaces/workspace-queries';
import { ROLES, type Member, type Role, type Workspace } from '@/lib/api-types';
import { ROLE_LABELS } from '@/lib/format';

export function SettingsPage() {
  const workspace = useCurrentWorkspace();
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-semibold">Settings</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Projects workspace={workspace} />
        <Members workspace={workspace} />
      </div>
    </div>
  );
}

function Projects({ workspace }: { workspace: Workspace }) {
  const { data, error, refetch } = useProjects(workspace.id);
  const create = useCreateProject(workspace.id);
  const remove = useDeleteProject(workspace.id);
  const [name, setName] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ name: name.trim() }, { onSuccess: () => setName('') });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Projects</h2>
        </CardTitle>
        <CardDescription>Every task belongs to one.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {canWrite(workspace) && (
          <form className="flex gap-2" onSubmit={submit}>
            <Input
              aria-label="Project name"
              placeholder="New project"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              Add
            </Button>
          </form>
        )}
        {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
        {!data && !error && <PageLoader />}
        {data?.length === 0 && <p className="text-muted-foreground text-sm">No projects yet.</p>}
        <ul className="divide-y">
          {data?.map((project) => (
            <li key={project.id} className="flex min-h-12 items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 truncate text-sm">{project.name}</span>
              {workspace.role === 'OWNER' && (
                <ConfirmButton
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete ${project.name}`}
                  title={`Delete “${project.name}”?`}
                  description="All its tasks will be deleted too. This cannot be undone."
                  confirmLabel="Delete project"
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate(project.id)}
                >
                  <Trash2 />
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Members({ workspace }: { workspace: Workspace }) {
  const { data, error, refetch } = useMembers(workspace.id);
  const isOwner = workspace.role === 'OWNER';

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Members</h2>
        </CardTitle>
        <CardDescription>
          Owners manage people, members edit tasks, viewers only look.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {isOwner && <AddMember workspaceId={workspace.id} />}
        {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
        {!data && !error && <PageLoader />}
        <ul className="divide-y">
          {data?.map((member) => (
            <MemberRow
              key={member.userId}
              workspaceId={workspace.id}
              member={member}
              editable={isOwner}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function AddMember({ workspaceId }: { workspaceId: string }) {
  const add = useAddMember(workspaceId);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('MEMBER');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate({ email, role }, { onSuccess: () => setEmail('') });
  };

  return (
    <form className="flex flex-wrap gap-2" onSubmit={submit}>
      <Input
        type="email"
        required
        aria-label="Email"
        placeholder="Email of a registered user"
        className="min-w-48 flex-1"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <RoleSelect label="Role" value={role} onChange={setRole} />
      <Button type="submit" disabled={add.isPending}>
        Add
      </Button>
    </form>
  );
}

function MemberRow(props: { workspaceId: string; member: Member; editable: boolean }) {
  const { workspaceId, member, editable } = props;
  const changeRole = useChangeRole(workspaceId);
  const remove = useRemoveMember(workspaceId);
  const busy = changeRole.isPending || remove.isPending;

  return (
    <li className="flex min-h-14 items-center gap-2 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{member.name}</div>
        <div className="text-muted-foreground truncate">{member.email}</div>
      </div>
      {editable ? (
        <>
          <RoleSelect
            label={`Role of ${member.name}`}
            // Show the new role while it is being saved.
            value={changeRole.isPending ? changeRole.variables.role : member.role}
            disabled={busy}
            onChange={(role) => changeRole.mutate({ userId: member.userId, role })}
          />
          <ConfirmButton
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${member.name}`}
            title={`Remove ${member.name}?`}
            description="They lose access at once. Their tasks stay and become unassigned."
            confirmLabel="Remove"
            disabled={busy}
            onConfirm={() => remove.mutate(member.userId)}
          >
            <Trash2 />
          </ConfirmButton>
        </>
      ) : (
        <span className="text-muted-foreground">{ROLE_LABELS[member.role]}</span>
      )}
    </li>
  );
}

function RoleSelect(props: {
  label: string;
  value: Role;
  disabled?: boolean;
  onChange: (role: Role) => void;
}) {
  return (
    <NativeSelect
      aria-label={props.label}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange(event.target.value as Role)}
    >
      {ROLES.map((role) => (
        <NativeSelectOption key={role} value={role}>
          {ROLE_LABELS[role]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
