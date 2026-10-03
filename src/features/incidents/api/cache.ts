/**
 * An incident can be cached in two places: its detail entry and any list
 * pages that contain it. These helpers keep both in step.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { Incident, IncidentListResponse } from '@/api/schemas';
import { incidentKeys } from './query-keys';

export function findIncidentInLists(queryClient: QueryClient, id: string): Incident | undefined {
  for (const [, page] of queryClient.getQueriesData<IncidentListResponse>({ queryKey: incidentKeys.lists() })) {
    const match = page?.items.find((incident) => incident.id === id);
    if (match) return match;
  }
  return undefined;
}

export function getCachedIncident(queryClient: QueryClient, id: string): Incident | undefined {
  return queryClient.getQueryData<Incident>(incidentKeys.detail(id)) ?? findIncidentInLists(queryClient, id);
}

export function updateCachedIncident(
  queryClient: QueryClient,
  id: string,
  update: (incident: Incident) => Incident,
): void {
  queryClient.setQueryData<Incident>(incidentKeys.detail(id), (incident) => incident && update(incident));
  queryClient.setQueriesData<IncidentListResponse>({ queryKey: incidentKeys.lists() }, (page) => {
    if (!page?.items.some((incident) => incident.id === id)) return page;
    return { ...page, items: page.items.map((incident) => (incident.id === id ? update(incident) : incident)) };
  });
}

/**
 * The detail view can render from a list copy while its own request is in
 * flight. That copy is placeholder data, not a cache entry, so an optimistic
 * change made in that window would only reach the lists and the open panel
 * wouldn't show it until the server answered. Seeding the detail entry from
 * the list copy first makes the change show up everywhere at once.
 */
export function primeDetailFromList(queryClient: QueryClient, id: string): void {
  if (queryClient.getQueryData(incidentKeys.detail(id))) return;
  const fromList = findIncidentInLists(queryClient, id);
  if (fromList) queryClient.setQueryData(incidentKeys.detail(id), fromList);
}

/** True while any status, assignee or note change to this incident is in flight. */
export function hasPendingChanges(queryClient: QueryClient, id: string, { excludingOne = false } = {}): boolean {
  return queryClient.isMutating({ mutationKey: incidentKeys.detail(id) }) > (excludingOne ? 1 : 0);
}

/**
 * Refetch from the server once the last pending change to this incident
 * settles. Refetching earlier would overwrite the optimistic state of the
 * changes still in flight.
 */
export function reconcileIncident(queryClient: QueryClient, id: string): Promise<void> {
  // Called from onSettled, where the settling mutation still counts as pending.
  if (hasPendingChanges(queryClient, id, { excludingOne: true })) return Promise.resolve();
  return queryClient.invalidateQueries({ queryKey: incidentKeys.all });
}
