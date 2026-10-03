import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '@/test/axe';
import { server } from '@/test/msw-server';
import { recordRequests, renderApp } from '@/test/render-app';

const table = () => screen.getByRole('table');
/** Body rows only. */
const dataRows = () => within(table()).getAllByRole('row').slice(1);

describe('incident list', () => {
  it('shows the first page of incidents in an accessible table', async () => {
    renderApp();

    const results = await screen.findByRole('table', { name: /incidents sorted by last updated, newest first/i });
    expect(await screen.findByText('1,200 incidents')).toBeInTheDocument();
    expect(within(results).getAllByRole('row')).toHaveLength(26);
    expect(within(results).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Select all incidents on this page',
      'ID',
      'Title',
      'Severity',
      'Status',
      'Service',
      'Assignee',
      'Last updated',
    ]);
    expect(within(results).getByRole('columnheader', { name: 'Last updated' })).toHaveAttribute('aria-sort', 'descending');
    await expectNoAxeViolations();
  });

  it('searches once the user stops typing and keeps the search in the URL', async () => {
    const requests = recordRequests('GET', '/api/incidents');
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    await user.type(screen.getByRole('searchbox', { name: 'Search incidents' }), 'payments');

    await waitFor(() => expect(currentUrl()).toBe('/incidents?q=payments'));
    await waitFor(() => expect(screen.getByText(/^\d+ incidents$/)).not.toHaveTextContent('1,200'));
    for (const row of dataRows()) expect(row).toHaveTextContent(/payments/i);

    // One request for the finished term, not one per keystroke.
    const searchedTerms = requests.map((request) => new URL(request.url).searchParams.get('q')).filter(Boolean);
    expect(searchedTerms).toEqual(['payments']);
  });

  it('restores the full list when the search is cleared', async () => {
    const { user, currentUrl } = renderApp('/incidents?q=payments');
    const search = await screen.findByRole('searchbox', { name: 'Search incidents' });
    expect(search).toHaveValue('payments');
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(await screen.findByText('1,200 incidents')).toBeInTheDocument();
    expect(currentUrl()).toBe('/incidents');
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
  });

  it('combines filters, shows them as removable chips and clears them all', async () => {
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Status filter' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Triggered' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Severity filter' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Critical' }));
    await user.keyboard('{Escape}');

    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered&severity=critical'));
    await waitFor(() => {
      for (const row of dataRows()) {
        expect(row).toHaveTextContent('Triggered');
        expect(row).toHaveTextContent('Critical');
      }
    });
    expect(screen.getByRole('button', { name: 'Status filter, 1 selected' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter Status: Triggered' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove filter Severity: Critical' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered'));

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents'));
    expect(await screen.findByText('1,200 incidents')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search incidents' })).toHaveFocus();
  });

  it('ignores invalid values in a shared URL', async () => {
    renderApp('/incidents?status=exploded,triggered&sort=__proto__&order=sideways&pageSize=7&page=-2');

    expect(await screen.findByRole('table', { name: /sorted by last updated, newest first/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Status filter, 1 selected' })).toBeInTheDocument();
    await waitFor(() => {
      for (const row of dataRows()) expect(row).toHaveTextContent('Triggered');
    });
    expect(screen.getByText('Page 1 of', { exact: false })).toBeInTheDocument();
  });

  it('explains when nothing matches and offers a way out', async () => {
    const { user } = renderApp('/incidents?q=no-such-incident');

    expect(await screen.findByRole('heading', { name: 'No incidents match your filters' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText('1,200 incidents')).toBeInTheDocument();
  });

  it('shows a plain-language error with a working retry', async () => {
    let failuresLeft = 1;
    server.use(
      http.get('/api/incidents', () => {
        if (failuresLeft-- > 0) {
          return HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'deadlock in incidents.sql line 42' }, { status: 500 });
        }
        return undefined;
      }),
    );
    const { user } = renderApp();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load incidents");
    expect(alert).not.toHaveTextContent('deadlock');

    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('pages through results and keeps the page in the URL', async () => {
    const { user, currentUrl } = renderApp();
    expect(await screen.findByText('Page 1 of 48')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Page 2 of 48')).toBeInTheDocument();
    expect(currentUrl()).toBe('/incidents?page=2');
    expect(screen.getByText(/^Showing/)).toHaveTextContent('Showing 26 to 50 of 1,200');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50');
    await waitFor(() => expect(currentUrl()).toBe('/incidents?pageSize=50'));
    expect(await screen.findByText('Page 1 of 24')).toBeInTheDocument();
  });

  it('sorts by severity from the column header', async () => {
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    await user.click(within(table()).getByRole('button', { name: 'Severity' }));

    await waitFor(() => expect(currentUrl()).toBe('/incidents?sort=severity'));
    expect(within(table()).getByRole('columnheader', { name: 'Severity' })).toHaveAttribute('aria-sort', 'descending');
    await waitFor(() => expect(dataRows()[0]).toHaveTextContent('Critical'));
  });

  it('moves between incidents with the arrow keys and opens one with Enter', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');
    const [first, second] = within(table()).getAllByRole('link');
    if (!first || !second) throw new Error('Expected at least two incidents');

    first.focus();
    await user.keyboard('{ArrowDown}');
    expect(second).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(first).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: first.textContent ?? '' })).toBeInTheDocument();
  });
});
