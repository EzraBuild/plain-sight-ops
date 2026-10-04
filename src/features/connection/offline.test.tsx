import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { configureMock, setMockOffline } from '@/mocks/settings';
import { recordRequests, renderApp } from '@/test/render-app';

const goOffline = () => act(() => setMockOffline(true));
const goOnline = () => act(() => setMockOffline(false));

async function openTriggered() {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: ['triggered'], pageSize: 1 });
  const incident = items[0];
  if (!incident) throw new Error('No triggered incident in the seed');
  const app = renderApp(`/incidents/${incident.id}`);
  const panel = await screen.findByRole('dialog', { name: incident.title });
  const acknowledge = await within(panel).findByRole('button', { name: 'Acknowledge' });
  return { ...app, panel, acknowledge };
}

const currentStep = (panel: HTMLElement) => within(panel).getByRole('listitem', { current: 'step' });

describe('offline', () => {
  it('shows a change made offline at once and sends it when the connection is back', async () => {
    const requests = recordRequests('PATCH', /\/status$/);
    const { user, panel, acknowledge } = await openTriggered();

    goOffline();
    expect(await screen.findByText("You're offline.")).toBeInTheDocument();
    await user.click(acknowledge);

    await waitFor(() => expect(currentStep(panel)).toHaveTextContent('Acknowledged'));
    expect(await screen.findByText('1 change waiting to be sent when the connection is back.')).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    goOnline();
    expect(await screen.findByText('Back online')).toBeInTheDocument();
    expect(screen.getByText('Sending 1 change made while offline.')).toBeInTheDocument();
    expect(await screen.findByText('Status changed to Acknowledged.')).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(screen.queryByText("You're offline.")).not.toBeInTheDocument();
  });

  it('asks before the tab is closed while changes are waiting', async () => {
    const { user, acknowledge } = await openTriggered();
    const tryToLeave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(tryToLeave()).toBe(false);

    goOffline();
    await user.click(acknowledge);
    await screen.findByText(/1 change waiting/);
    expect(tryToLeave()).toBe(true);

    goOnline();
    await screen.findByText('Status changed to Acknowledged.');
    expect(tryToLeave()).toBe(false);
  });

  it('explains a page that has not loaded yet instead of showing a spinner', async () => {
    // As if the page opened without a connection: main.tsx starts TanStack Query offline in that case.
    configureMock({ offline: true });
    onlineManager.setOnline(false);
    renderApp();

    expect(await screen.findByRole('heading', { name: "You're offline" })).toBeInTheDocument();
    expect(screen.getByText(/This page hasn't loaded yet/)).toBeInTheDocument();

    goOnline();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('says when the page on screen is an older one that could not be replaced', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    goOffline();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText(/this is still the previous page/)).toBeInTheDocument();

    goOnline();
    await waitFor(() => expect(screen.queryByText(/this is still the previous page/)).not.toBeInTheDocument());
    expect(screen.getByText('Page 2 of 48')).toBeInTheDocument();
  });
});
