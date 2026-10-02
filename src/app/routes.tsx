import { Navigate, type RouteObject } from 'react-router';
import { loadIncidentDrawer } from '@/features/incidents/detail/load-drawer';
import { IncidentListPage } from '@/features/incidents/list/incident-list-page';
import { AppLayout } from './app-layout';
import { AppLoading } from './app-loading';
import { NotFoundPage, RouteError } from './error-pages';

/**
 * Error boundaries are nested so a failure is contained as tightly as
 * possible: a broken detail panel keeps the list, a broken page keeps the
 * header, and only a broken layout takes over the whole screen.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <AppLoading />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Navigate to="/incidents" replace /> },
          {
            path: 'incidents',
            element: <IncidentListPage />,
            children: [
              {
                path: ':incidentId',
                // If this chunk itself fails to download, the page-level boundary
                // above reports it; IncidentDrawerError covers errors inside the panel.
                lazy: async () => {
                  const { IncidentDrawer, IncidentDrawerError } = await loadIncidentDrawer();
                  return { Component: IncidentDrawer, ErrorBoundary: IncidentDrawerError };
                },
              },
            ],
          },
          {
            path: 'incidents/new',
            // Loaded on demand: most sessions never open the form.
            lazy: async () => ({
              Component: (await import('@/features/incidents/create/create-incident-page')).CreateIncidentPage,
            }),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
