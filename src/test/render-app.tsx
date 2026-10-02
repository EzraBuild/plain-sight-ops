import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createAppQueryClient, AppProviders } from '@/app/providers';
import { routes } from '@/app/routes';
import { server } from './msw-server';

/**
 * Renders the real app (routes, providers, toasts) at `path`, backed by the
 * MSW mock API. Only retries are switched off, so failures show immediately.
 */
export function renderApp(path = '/incidents') {
  const queryClient = createAppQueryClient({ queries: { retry: false }, mutations: { retryDelay: 0 } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();

  const view = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );

  return {
    ...view,
    user,
    router,
    queryClient,
    /** Current path plus search string, e.g. "/incidents?q=db". */
    currentUrl: () => `${router.state.location.pathname}${router.state.location.search}`,
  };
}

/** Records every request the app sends that matches `method` and `path`. */
export function recordRequests(method: string, path: string | RegExp) {
  const requests: Request[] = [];
  server.events.on('request:start', ({ request }) => {
    const { pathname } = new URL(request.url);
    const matches = typeof path === 'string' ? pathname === path : path.test(pathname);
    if (request.method === method && matches) requests.push(request.clone());
  });
  return requests;
}
