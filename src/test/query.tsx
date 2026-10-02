import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createQueryClient } from '@/lib/query-client';

/** No query retries and no retry delays, so failures surface immediately in tests. */
export function createTestQueryClient(): QueryClient {
  return createQueryClient({ queries: { retry: false }, mutations: { retryDelay: 0 } });
}

export function createQueryWrapper(queryClient = createTestQueryClient()) {
  function QueryWrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper: QueryWrapper };
}
