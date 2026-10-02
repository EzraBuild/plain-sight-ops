import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/render-app';
import { RouteError } from './error-pages';

/** Renders RouteError for a route whose loader throws `error`. */
function renderRouteError(error: unknown) {
  const router = createMemoryRouter([
    {
      path: '/',
      element: <p>Never shown</p>,
      errorElement: <RouteError />,
      loader: () => {
        throw error;
      },
    },
  ]);
  render(<RouterProvider router={router} />);
}

describe('app shell', () => {
  it('sends the root URL to the incident list', async () => {
    const { currentUrl } = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Incidents', level: 1 })).toBeInTheDocument();
    expect(currentUrl()).toBe('/incidents');
  });

  it('marks the current section in the main navigation', async () => {
    renderApp('/incidents');

    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(nav.querySelector('a[aria-current="page"]')).toHaveTextContent('Incidents');
  });

  it('shows a not-found page inside the layout for unknown URLs', async () => {
    renderApp('/no-such-page');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to incidents' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});

describe('route error boundary', () => {
  it('explains unexpected errors in plain language without technical details', async () => {
    renderRouteError(new TypeError("Cannot read properties of undefined (reading 'status')"));

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your data is safe');
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });

  it('suggests reloading when part of the app failed to download', async () => {
    renderRouteError(new TypeError('Failed to fetch dynamically imported module: /assets/create-incident-page.js'));

    expect(await screen.findByRole('heading', { name: "This page didn't load" })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/new version was just released/);
  });
});
