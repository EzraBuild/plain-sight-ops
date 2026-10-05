import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import type { Incident } from '@/api/schemas';
import { renderApp } from '@/test/render-app';

async function openFirst(status: Incident['status']) {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: [status], pageSize: 1 });
  const incident = items[0];
  if (!incident) throw new Error(`No ${status} incident in the seed`);
  renderApp(`/incidents/${incident.id}`);
  return screen.findByRole('dialog', { name: incident.title });
}

describe('time in each status', () => {
  it('shows how long a resolved incident spent in each status before it was resolved', async () => {
    const panel = await openFirst('resolved');

    expect(await within(panel).findByRole('heading', { name: 'Time in each status' })).toBeInTheDocument();
    expect(within(panel).getByText(/^Resolved after/)).toBeInTheDocument();
    const statuses = within(panel).getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(statuses.some((text) => /^Triggered.*(min|h|d)$/.test(text))).toBe(true);
  });

  it('keeps counting for an incident that is still open', async () => {
    const panel = await openFirst('investigating');

    expect(await within(panel).findByText(/so far$/)).toHaveTextContent(/^Open for .+ so far$/);
  });
});
