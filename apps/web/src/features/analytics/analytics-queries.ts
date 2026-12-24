import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Summary, TrendPoint } from '@/lib/api-types';
import { keys } from '@/lib/query-keys';

export function useSummary(ws: string) {
  return useQuery({
    queryKey: keys.summary(ws),
    queryFn: ({ signal }) => api<Summary>(`/workspaces/${ws}/analytics/summary`, { signal }),
  });
}

export function useCompletionTrend(ws: string, weeks: number) {
  return useQuery({
    queryKey: keys.trend(ws, weeks),
    queryFn: ({ signal }) =>
      api<TrendPoint[]>(`/workspaces/${ws}/analytics/completion-trend?weeks=${weeks}`, { signal }),
    placeholderData: keepPreviousData,
  });
}
