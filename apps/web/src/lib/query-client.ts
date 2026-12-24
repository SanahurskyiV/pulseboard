import { MutationCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, errorMessage } from './api-error';
import { getSession, subscribeToSession } from './session';

declare module '@tanstack/react-query' {
  interface Register {
    /** showsOwnErrors: the form displays the error itself, so no toast. */
    mutationMeta: { showsOwnErrors?: boolean };
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Socket events invalidate what changes, so there is no need to refetch on every mount.
      staleTime: 30_000,
      // Repeating a 403 or 404 gives the same answer.
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  },
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      if (!mutation.meta?.showsOwnErrors) toast.error(errorMessage(error));
    },
  }),
});

/** One user's data must never be shown to the next one in the same tab. */
let cachedFor: string | null = null;
subscribeToSession(() => {
  const session = getSession();
  const userId = session.status === 'signed-in' ? session.user.id : null;
  if (userId === cachedFor) return;
  cachedFor = userId;
  queryClient.clear();
});
