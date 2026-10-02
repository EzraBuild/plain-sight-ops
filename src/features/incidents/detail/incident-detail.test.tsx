import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import type { IncidentStatus } from '@/domain/incident';
import { CURRENT_USER } from '@/lib/session';
import { configureMock } from '@/mocks/settings';
import { expectNoAxeViolations } from '@/test/axe';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render-app';

const LIST_PATH = '/incidents?status=triggered&pageSize=10';

/** Opens the first incident in the list by clicking its row link, like a user would. */
async function openFromList(path = LIST_PATH) {
  const app = renderApp(path);
  const table = await screen.findByRole('table');
  const [link] = within(table).getAllByRole('link');
  if (!link) throw new Error('Expected at least one incident');
  const row = link.closest('tr');
  if (!row) throw new Error('Expected the link to sit in a table row');

  await app.user.click(link);
  const dialog = await screen.findByRole('dialog', { name: link.textContent ?? '' });
  return { ...app, dialog, link, row };
}

/** Opens an incident directly by URL, for tests that need a specific one. */
async function openIncident(status: IncidentStatus, matches: (assigneeId: string | undefined) => boolean = () => true) {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: [status], pageSize: 100 });
  const incident = items.find((candidate) => matches(candidate.assignee?.id));
  if (!incident) throw new Error(`No suitable ${status} incident in the seed`);
  const app = renderApp(`/incidents/${incident.id}`);
  const dialog = await screen.findByRole('dialog', { name: incident.title });
  return { ...app, dialog, incident };
}

const currentStep = (dialog: HTMLElement) => within(dialog).getByRole('listitem', { current: 'step' });

describe('incident detail panel', () => {
  it('opens over the list and returns to the same list state and row when closed', async () => {
    const { user, dialog, link, currentUrl } = await openFromList();

    expect(currentUrl()).toMatch(/^\/incidents\/INC-\d+\?status=triggered&pageSize=10$/);
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Focus is trapped inside the panel.
    for (let i = 0; i < 20; i += 1) await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(currentUrl()).toBe('/incidents?status=triggered&pageSize=10');
    await waitFor(() => expect(link).toHaveFocus());
  });

  it('has no detectable accessibility problems', async () => {
    await openFromList();
    await expectNoAxeViolations();
  });

  it('changes the status straight away and confirms it once the server agrees', async () => {
    server.use(
      http.patch('/api/incidents/:incidentId/status', async () => {
        await delay(400);
      }),
    );
    const { user, dialog, row } = await openFromList();
    expect(currentStep(dialog)).toHaveTextContent('Triggered');

    await user.click(within(dialog).getByRole('button', { name: 'Acknowledge' }));

    // Updated before the server has answered, in the panel and in the list behind it.
    await waitFor(() => {
      expect(within(dialog).getByText('Saving')).toBeInTheDocument();
      expect(currentStep(dialog)).toHaveTextContent('Acknowledged');
    });
    expect(row).toHaveTextContent('Acknowledged');

    expect(await screen.findByText('Status changed to Acknowledged.')).toBeInTheDocument();
    expect(within(dialog).queryByText('Saving')).not.toBeInTheDocument();
    expect(await within(dialog).findByText(/You changed the status from Triggered to Acknowledged/)).toBeInTheDocument();
  });

  it('rolls back and explains why when another user changed the incident first', async () => {
    configureMock({ conflictRate: 1 });
    const { user, dialog, row } = await openFromList();

    await user.click(within(dialog).getByRole('button', { name: 'Acknowledge' }));

    expect(await screen.findByText("Couldn't update the status")).toBeInTheDocument();
    expect(screen.getByText(/Someone else changed this incident first/)).toBeInTheDocument();
    await waitFor(() => expect(currentStep(dialog)).toHaveTextContent('Triggered'));
    expect(row).toHaveTextContent('Triggered');
    expect(row).not.toHaveTextContent('Acknowledged');
  });

  it('keeps announcements and error toasts audible while the panel hides the page', async () => {
    await openFromList();

    for (const region of document.querySelectorAll('[aria-live]')) {
      expect(region.closest('[aria-hidden="true"]')).toBeNull();
    }
    expect(screen.getByRole('table', { hidden: true }).closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('adds a note immediately and renders it as plain text', async () => {
    server.use(
      http.post('/api/incidents/:incidentId/notes', async () => {
        await delay(400);
      }),
    );
    const { user, dialog } = await openFromList();
    const noteBox = within(dialog).getByRole('textbox', { name: 'Add a note' });
    const message = 'Payload had <img src=x onerror=alert(1)> in it';

    await user.type(noteBox, message);
    await user.click(within(dialog).getByRole('button', { name: 'Add note' }));

    const timeline = within(dialog).getByRole('list', { name: 'Timeline, newest first' });
    expect(await within(timeline).findByText(message)).toBeInTheDocument();
    expect(within(timeline).getByText('(sending)')).toBeInTheDocument();
    expect(noteBox).toHaveValue('');
    expect(dialog.querySelector('img')).toBeNull();

    await waitFor(() => expect(within(timeline).queryByText('(sending)')).not.toBeInTheDocument());
    expect(await screen.findByText('Note added.')).toBeInTheDocument();
  });

  it('rejects an empty note and gives the text back when saving fails', async () => {
    server.use(
      http.post('/api/incidents/:incidentId/notes', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'Server error' }, { status: 500 }),
      ),
    );
    const { user, dialog } = await openFromList();
    const noteBox = within(dialog).getByRole('textbox', { name: 'Add a note' });
    const addNote = within(dialog).getByRole('button', { name: 'Add note' });

    await user.type(noteBox, '   ');
    await user.click(addNote);
    expect(await within(dialog).findByText('Note cannot be empty.')).toBeInTheDocument();
    expect(noteBox).toHaveAttribute('aria-invalid', 'true');
    expect(noteBox).toHaveAccessibleDescription(/Note cannot be empty/);

    await user.clear(noteBox);
    await user.type(noteBox, 'Restarted the pods.');
    await user.click(addNote);

    expect(await screen.findByText("Couldn't add the note")).toBeInTheDocument();
    await waitFor(() => expect(noteBox).toHaveValue('Restarted the pods.'));
    expect(noteBox).toHaveAccessibleDescription(/wasn't saved/);
    expect(noteBox).toHaveFocus();
  });

  it('assigns the incident to the current user', async () => {
    const { user, dialog } = await openIncident('investigating', (assigneeId) => assigneeId !== CURRENT_USER.id);

    await user.click(within(dialog).getByRole('button', { name: 'Assign to me' }));

    await waitFor(() =>
      expect(within(dialog).getByRole('combobox', { name: 'Assignee' })).toHaveValue(CURRENT_USER.id),
    );
    expect(await screen.findByText('Assigned to Current User.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Assign to me' })).not.toBeInTheDocument();
  });

  it('reopens a resolved incident', async () => {
    const { user, dialog } = await openIncident('resolved');

    await user.click(within(dialog).getByRole('button', { name: 'Reopen' }));

    await waitFor(() => expect(currentStep(dialog)).toHaveTextContent('Investigating'));
    expect(await screen.findByText('Status changed to Investigating.')).toBeInTheDocument();
  });

  it('says so when the incident does not exist', async () => {
    renderApp('/incidents/INC-0');

    const dialog = await screen.findByRole('dialog', { name: 'Incident not found' });
    expect(within(dialog).getByText("INC-0 doesn't exist")).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Back to incidents' })).toBeInTheDocument();
  });
});
