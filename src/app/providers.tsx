import { MutationCache, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/errors';
import { createQueryClient } from '@/lib/query-client';

export function AppProviders({ children }: { children: ReactNode }) {
  // Created once per app instance, never shared across renders or tests.
  const [queryClient] = useState(() =>
    createQueryClient(
      {},
      {
        // One place to report failed changes, so it still works after the
        // component that started the change has unmounted.
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            const title = mutation.meta?.errorTitle;
            if (title) toast.error(title, { description: getErrorMessage(error) });
          },
        }),
      },
    ),
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
