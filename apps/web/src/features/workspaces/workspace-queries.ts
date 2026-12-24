import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Member, Page, Project, Role, Workspace } from '@/lib/api-types';
import { keys } from '@/lib/query-keys';

export function useWorkspaces() {
  return useQuery({
    queryKey: keys.workspaces,
    queryFn: ({ signal }) => api<Workspace[]>('/workspaces', { signal }),
  });
}

export function useCreateWorkspace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string }) => api<Workspace>('/workspaces', { method: 'POST', body }),
    // Returning the promise keeps the mutation pending until the list contains the new workspace,
    // so the page we navigate to finds it.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.workspaces }),
  });
}

export function useMembers(ws: string) {
  return useQuery({
    queryKey: keys.members(ws),
    queryFn: ({ signal }) => api<Member[]>(`/workspaces/${ws}/members`, { signal }),
  });
}

/** The first 100 projects by name: enough for a drop-down. More would need a search box. */
export function useProjects(ws: string) {
  return useQuery({
    queryKey: keys.projects(ws),
    queryFn: ({ signal }) => api<Page<Project>>(`/workspaces/${ws}/projects?limit=100`, { signal }),
    select: (page) => page.data,
  });
}

/** Projects and members affect tasks and analytics too, so refresh the whole workspace. */
function useWorkspaceWrite<Variables, Result = void>(
  ws: string,
  write: (variables: Variables) => Promise<Result>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.workspaces }),
        client.invalidateQueries({ queryKey: keys.workspace(ws) }),
      ]),
  });
}

export const useCreateProject = (ws: string) =>
  useWorkspaceWrite(ws, (body: { name: string }) =>
    api<Project>(`/workspaces/${ws}/projects`, { method: 'POST', body }),
  );

export const useDeleteProject = (ws: string) =>
  useWorkspaceWrite(ws, (projectId: string) =>
    api(`/workspaces/${ws}/projects/${projectId}`, { method: 'DELETE' }),
  );

export const useAddMember = (ws: string) =>
  useWorkspaceWrite(ws, (body: { email: string; role: Role }) =>
    api<Member>(`/workspaces/${ws}/members`, { method: 'POST', body }),
  );

export const useChangeRole = (ws: string) =>
  useWorkspaceWrite(ws, ({ userId, role }: { userId: string; role: Role }) =>
    api<Member>(`/workspaces/${ws}/members/${userId}`, { method: 'PATCH', body: { role } }),
  );

export const useRemoveMember = (ws: string) =>
  useWorkspaceWrite(ws, (userId: string) =>
    api(`/workspaces/${ws}/members/${userId}`, { method: 'DELETE' }),
  );
