import { MutationCache, QueryClientProvider, type DefaultOptions, type QueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/errors';
import { ThemeProvider } from '@/components/theme';
import { createQueryClient } from '@/lib/query-client';

/** Shared query defaults plus one place that reports failed changes. */
export function createAppQueryClient(defaultOptions?: DefaultOptions): QueryClient {
  return createQueryClient(defaultOptions, {
    // Reporting from the cache rather than from components means a failure
    // still shows up after the component that started it has unmounted.
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        const title = mutation.meta?.errorTitle;
        if (title) toast.error(title, { description: getErrorMessage(error) });
      },
    }),
  });
}

interface AppProvidersProps {
  children: ReactNode;
  /** Tests pass their own client to switch off retries. */
  queryClient?: QueryClient;
}

export function AppProviders({ children, queryClient: providedClient }: AppProvidersProps) {
  // Created once per app instance, never shared across renders or tests.
  const [queryClient] = useState(() => providedClient ?? createAppQueryClient());
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
}
