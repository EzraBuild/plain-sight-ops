import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchIncident, fetchIncidents, fetchIncidentStats } from '@/api/endpoints';
import type { IncidentListQuery } from '@/api/list-query';
import type { Incident } from '@/api/schemas';
import { findIncidentInLists } from './cache';
import { incidentKeys } from './query-keys';

/**
 * Each query gets its own cache entry, so a slow response for an old search
 * can never overwrite a newer one. When the query changes, React Query aborts
 * the previous request through the signal passed to fetch.
 */
export function useIncidents(query: IncidentListQuery) {
  return useQuery({
    queryKey: incidentKeys.list(query),
    queryFn: ({ signal }) => fetchIncidents(query, signal),
    // Keep the current page on screen while the next one loads instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });
}

/**
 * The overview numbers. Under incidentKeys.all, so every change made here
 * refetches them; real-time events from teammates refetch them as well.
 */
export function useIncidentStats() {
  return useQuery({
    queryKey: incidentKeys.stats(),
    queryFn: ({ signal }) => fetchIncidentStats(signal),
    placeholderData: keepPreviousData,
  });
}

export function useIncidentDetail(incidentId: string) {
  const queryClient = useQueryClient();
  return useQuery<Incident>({
    queryKey: incidentKeys.detail(incidentId),
    queryFn: ({ signal }) => fetchIncident(incidentId, signal),
    // List rows are full incidents, so the detail view can render immediately
    // from the list while the detail request is in flight.
    placeholderData: () => findIncidentInLists(queryClient, incidentId),
  });
}
