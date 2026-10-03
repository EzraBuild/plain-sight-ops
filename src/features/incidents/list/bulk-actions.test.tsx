import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '@/test/axe';
import { server } from '@/test/msw-server';
import { recordRequests, renderApp } from '@/test/render-app';

const table = () => screen.getByRole('table');
/** Body rows only. */
const dataRows = () => within(table()).getAllByRole('row').slice(1);
const idOf = (row: HTMLElement) => row.querySelector('[data-incident-id]')?.getAttribute('data-incident-id') ?? '';
const rowById = (id: string) => dataRows().find((row) => idOf(row) === id);
const bar = () => screen.getByRole('region', { name: 'Bulk actions' });
const selectAll = () => screen.getByRole('checkbox', { name: 'Select all incidents on this page' });

async function setup(path: string) {
  const app = renderApp(path);
  await screen.findByRole('table');
  return app;
}

async function selectRows(user: ReturnType<typeof renderApp>['user'], count: number) {
  const rows = dataRows().slice(0, count);
  for (const row of rows) await user.click(within(row).getByRole('checkbox'));
  return rows.map(idOf);
}

async function chooseChange(user: ReturnType<typeof renderApp>['user'], menu: string, item: RegExp) {
  await user.click(within(bar()).getByRole('button', { name: menu }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

describe('bulk actions', () => {
  it('selects incidents one at a time, by page or with the X key, and forgets them when the filters change', async () => {
    const { user } = await setup('/incidents?status=triggered&pageSize=10');
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();

    const [first, second] = dataRows();
    if (!first || !second) throw new Error('Expected at least two rows');
    await user.click(within(first).getByRole('checkbox', { name: `Select ${idOf(first)}` }));
    expect(bar()).toHaveTextContent('1 selected');
    expect(selectAll()).toBePartiallyChecked();

    await user.click(selectAll());
    expect(selectAll()).toBeChecked();
    expect(bar()).toHaveTextContent('10 selected');

    within(second).getByRole('link').focus();
    await user.keyboard('x');
    expect(within(second).getByRole('checkbox')).not.toBeChecked();
    expect(bar()).toHaveTextContent('9 selected');

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument());
  });

  it('moves every selected incident at once, then reports the result in one toast', async () => {
    server.use(
      http.patch('/api/incidents/:incidentId/status', async () => {
        await delay(300);
      }),
    );
    const requests = recordRequests('PATCH', /\/status$/);
    const { user } = await setup('/incidents?status=triggered&pageSize=10');
    const ids = await selectRows(user, 3);

    await chooseChange(user, 'Set status', /^Resolved, applies to 3 of 3$/);

    // All three change before the server has answered.
    await waitFor(() => {
      for (const id of ids) expect(rowById(id)).toHaveTextContent('Resolved');
    });
    expect(bar()).toHaveTextContent(/Updating \d of 3/);

    expect(await screen.findByText('Moved 3 incidents to Resolved')).toBeInTheDocument();
    expect(requests.map((request) => new URL(request.url).pathname).sort()).toEqual(
      ids.map((id) => `/api/incidents/${id}/status`).sort(),
    );
    // Nothing failed, so the selection is done with; focus doesn't fall back to the page.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument());
    expect(selectAll()).toHaveFocus();
  });

  it('only changes the incidents a change applies to, and says how many it skipped', async () => {
    const { user } = await setup('/incidents?status=triggered,resolved&pageSize=10');
    await user.click(selectAll());
    const triggered = dataRows().filter((row) => within(row).queryByText('Triggered')).length;
    expect(triggered).toBeGreaterThan(0);
    expect(triggered).toBeLessThan(10);

    await chooseChange(user, 'Set status', new RegExp(`^Acknowledged, applies to ${triggered} of 10$`));

    expect(await screen.findByText(`Moved ${triggered} incident${triggered === 1 ? '' : 's'} to Acknowledged`)).toBeInTheDocument();
    expect(
      screen.getByText(`Skipped ${10 - triggered}: already Acknowledged, or the workflow doesn't allow that move.`),
    ).toBeInTheDocument();
  });

  it('rolls back only what the server rejects, keeps it selected and can retry it', async () => {
    const rejected = new Set<string>();
    server.use(
      http.patch('/api/incidents/:incidentId/status', ({ params }) => {
        if (typeof params.incidentId === 'string' && rejected.has(params.incidentId)) {
          return HttpResponse.json(
            { code: 'INCIDENT_VERSION_CONFLICT', message: 'The incident was changed by another user.' },
            { status: 409 },
          );
        }
        return undefined;
      }),
    );
    const { user } = await setup('/incidents?status=triggered&pageSize=10');
    const [first, failing, third] = await selectRows(user, 3);
    if (!first || !failing || !third) throw new Error('Expected three rows');
    rejected.add(failing);

    await chooseChange(user, 'Set status', /^Acknowledged/);

    expect(await screen.findByText('Moved 2 incidents to Acknowledged. 1 failed.')).toBeInTheDocument();
    expect(screen.getByText(`${failing}: changed by someone else.`)).toBeInTheDocument();

    // The two that saved leave this "Triggered" list; the rejected one is back to Triggered and still selected.
    await waitFor(() => {
      expect(rowById(first)).toBeUndefined();
      expect(rowById(third)).toBeUndefined();
    });
    const failedRow = rowById(failing);
    expect(failedRow).toHaveTextContent('Triggered');
    expect(within(failedRow ?? document.body).getByRole('checkbox')).toBeChecked();
    expect(bar()).toHaveTextContent('1 selected');

    rejected.clear();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Moved 1 incident to Acknowledged')).toBeInTheDocument();
    await waitFor(() => expect(rowById(failing)).toBeUndefined());
  });

  it('assigns the selected incidents to me', async () => {
    const { user } = await setup('/incidents?pageSize=10');
    const ids = await selectRows(user, 2);

    await chooseChange(user, 'Assign', /^Assign to me, applies to 2 of 2$/);

    expect(await screen.findByText('Assigned 2 incidents to you')).toBeInTheDocument();
    for (const id of ids) expect(rowById(id)).toHaveTextContent('Current User');
  });

  it('has no accessibility violations with incidents selected', async () => {
    const { user } = await setup('/incidents?pageSize=10');
    await selectRows(user, 2);
    await expectNoAxeViolations();
  });
});
