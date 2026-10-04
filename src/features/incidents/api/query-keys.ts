import type { IncidentListQuery } from '@/api/list-query';

/**
 * Hierarchical keys, so one call can target everything (`all`), every list
 * page (`lists()`) or a single incident (`detail(id)`).
 */
export const incidentKeys = {
  all: ['incidents'] as const,
  lists: () => [...incidentKeys.all, 'list'] as const,
  list: (query: IncidentListQuery) => [...incidentKeys.lists(), query] as const,
  details: () => [...incidentKeys.all, 'detail'] as const,
  detail: (id: string) => [...incidentKeys.details(), id] as const,
  stats: () => [...incidentKeys.all, 'stats'] as const,
};
