import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { parseListQuery, toListSearchParams, type IncidentListQuery } from '@/api/list-query';

export type ListQueryUpdate = Partial<IncidentListQuery>;

/**
 * The list query lives in the URL, so every view can be shared and the back
 * button works. The URL is untrusted input, so it goes through the lenient
 * parser, which drops anything invalid.
 */
export function useListQuery() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => parseListQuery(searchParams), [searchParams]);

  const updateQuery = useCallback(
    (update: ListQueryUpdate, { replace = false }: { replace?: boolean } = {}) => {
      setSearchParams(
        (current) => {
          const next = { ...parseListQuery(current), ...update };
          // Changing what the list contains starts again from the first page.
          if (update.page === undefined) next.page = 1;
          return toListSearchParams(next, { omitDefaults: true });
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  return { query, updateQuery };
}

export function hasActiveFilters(query: IncidentListQuery): boolean {
  return Boolean(
    query.q || query.status.length || query.severity.length || query.service.length || query.createdFrom || query.createdTo,
  );
}

export const CLEARED_FILTERS: ListQueryUpdate = {
  q: '',
  status: [],
  severity: [],
  service: [],
  createdFrom: '',
  createdTo: '',
};
