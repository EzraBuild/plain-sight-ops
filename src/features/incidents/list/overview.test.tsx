import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidentStats } from '@/api/endpoints';
import { formatNumber } from '@/lib/format';
import { expectNoAxeViolations } from '@/test/axe';
import { renderApp } from '@/test/render-app';

const overview = () => screen.findByRole('region', { name: 'Overview' });

describe('incident overview', () => {
  it('shows the open, unacknowledged and recent numbers from the server', async () => {
    const stats = await fetchIncidentStats();
    renderApp();
    const region = await overview();

    const open = within(region).getByRole('button', { name: 'Open' });
    expect(open).toHaveAccessibleDescription(formatNumber(stats.open.total));
    expect(within(region).getByText(`Critical`).parentElement).toHaveTextContent(
      `Critical${formatNumber(stats.open.bySeverity.critical)}`,
    );
    expect(within(region).getByRole('button', { name: 'Needs acknowledgement' })).toHaveAccessibleDescription(
      formatNumber(stats.byStatus.triggered),
    );
    expect(within(region).getByRole('img', { name: /New incidents per hour over the last 24 hours/ })).toBeInTheDocument();
    expect(within(region).getByText('To acknowledge')).toBeInTheDocument();
    await expectNoAxeViolations();
  });

  it('filters the list from a card, and clears the filter from the same card', async () => {
    const { user, currentUrl } = renderApp();
    const region = await overview();
    const open = within(region).getByRole('button', { name: 'Open' });
    expect(open).toHaveAttribute('aria-pressed', 'false');

    await user.click(open);
    // Commas in the URL are percent-encoded.
    await waitFor(() => expect(decodeURIComponent(currentUrl())).toBe('/incidents?status=triggered,acknowledged,investigating'));
    expect(open).toHaveAttribute('aria-pressed', 'true');

    await user.click(within(region).getByRole('button', { name: 'Needs acknowledgement' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered'));
    expect(open).toHaveAttribute('aria-pressed', 'false');

    await user.click(within(region).getByRole('button', { name: 'Needs acknowledgement' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents'));
  });

  it('updates its counts after a change is made in the app', async () => {
    const stats = await fetchIncidentStats();
    const { user } = renderApp('/incidents?status=triggered&pageSize=10');
    const region = await overview();
    const needsAck = within(region).getByRole('button', { name: 'Needs acknowledgement' });
    expect(needsAck).toHaveAccessibleDescription(formatNumber(stats.byStatus.triggered));

    await user.click(within(screen.getByRole('table')).getAllByRole('link')[0] ?? document.body);
    const panel = await screen.findByRole('dialog');
    await user.click(await within(panel).findByRole('button', { name: 'Acknowledge' }));

    await waitFor(() => expect(needsAck).toHaveAccessibleDescription(formatNumber(stats.byStatus.triggered - 1)));
  });
});
