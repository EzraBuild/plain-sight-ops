import { QueryClient, type DefaultOptions } from '@tanstack/react-query';
import { isApiError } from '@/api/errors';

const MAX_RETRIES = 2;

/** Retry only failures that can fix themselves: network, timeouts and 5xx. Never 4xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_RETRIES && isApiError(error) && error.isRetryable;
}

/**
 * Caching strategy:
 * - Data is fresh for 15 s. Within that window, remounting a screen or
 *   reopening an incident reads from cache instead of refetching.
 * - Mutations patch the cache directly and then invalidate, so the UI never
 *   waits on a refetch to reflect the user's own change.
 * - Real-time events patch cached rows in place and mark lists stale.
 */
export function createQueryClient(defaultOptions: DefaultOptions = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      ...defaultOptions,
      queries: {
        staleTime: 15_000,
        retry: shouldRetry,
        ...defaultOptions.queries,
      },
      mutations: {
        retry: false,
        ...defaultOptions.mutations,
      },
    },
  });
}
