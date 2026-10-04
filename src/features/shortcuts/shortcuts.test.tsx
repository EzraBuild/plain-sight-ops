import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { isTypingTarget } from '@/lib/hotkeys';
import { configureMock } from '@/mocks/settings';
import { expectNoAxeViolations } from '@/test/axe';
import { recordRequests, renderApp } from '@/test/render-app';

const rowLinks = () => within(screen.getByRole('table')).getAllByRole('link');

async function openTriggered() {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: ['triggered'], pageSize: 10 });
  const incident = items.find((candidate) => candidate.assignee === null);
  if (!incident) throw new Error('No unassigned triggered incident in the seed');
  const app = renderApp(`/incidents/${incident.id}`);
  const panel = await screen.findByRole('dialog', { name: incident.title });
  await within(panel).findByRole('button', { name: 'Acknowledge' });
  return { ...app, panel, incident };
}

describe('keyboard shortcuts', () => {
  it('lists every shortcut behind "?"', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    await user.keyboard('?');
    const help = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(help).getByText('Next incident')).toBeInTheDocument();
    expect(within(help).getByText('Acknowledge')).toBeInTheDocument();
    expect(within(help).getByRole('checkbox', { name: /Single-key shortcuts/ })).toBeChecked();
    await expectNoAxeViolations();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument());
  });

  it('puts focus back where it was when the "?" dialog closes', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');
    await user.keyboard('jj');
    const row = rowLinks()[1];
    expect(row).toHaveFocus();

    await user.keyboard('?');
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.keyboard('{Escape}');

    // The dialog has no trigger button, so without this focus would fall back to the page.
    await waitFor(() => expect(row).toHaveFocus());
    await user.keyboard('k');
    expect(rowLinks()[0]).toHaveFocus();
  });

  it('moves between incidents with J and K, and jumps to search with /', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    await user.keyboard('j');
    expect(rowLinks()[0]).toHaveFocus();
    await user.keyboard('jj');
    expect(rowLinks()[2]).toHaveFocus();
    await user.keyboard('k');
    expect(rowLinks()[1]).toHaveFocus();

    await user.keyboard('/');
    const search = screen.getByRole('searchbox', { name: 'Search incidents' });
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute('aria-keyshortcuts', '/');

    // Letters typed into a field are just letters.
    await user.keyboard('jk');
    expect(search).toHaveValue('jk');
    expect(search).toHaveFocus();
  });

  it('opens the create form with C, keeping the list filters for later', async () => {
    const { user, currentUrl } = renderApp('/incidents?status=triggered');
    await screen.findByRole('table');

    await user.keyboard('c');
    await waitFor(() => expect(currentUrl()).toBe('/incidents/new?status=triggered'));
  });

  it('works the open incident: A acknowledges, M takes it, N goes to the note box', async () => {
    const { user, panel } = await openTriggered();
    expect(within(panel).getByRole('button', { name: 'Acknowledge' })).toHaveAttribute('aria-keyshortcuts', 'A');

    await user.keyboard('a');
    expect(await screen.findByText('Status changed to Acknowledged.')).toBeInTheDocument();

    await user.keyboard('m');
    expect(await screen.findByText('Assigned to Current User.')).toBeInTheDocument();

    await user.keyboard('n');
    const note = within(panel).getByRole('textbox', { name: 'Add a note' });
    expect(note).toHaveFocus();
    // The N itself isn't typed into the box.
    expect(note).toHaveValue('');
  });

  it('does nothing a role is not allowed to do', async () => {
    configureMock({ role: 'viewer' });
    const requests = recordRequests('PATCH', /\/api\/incidents\/.+/);
    const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: ['triggered'], pageSize: 1 });
    const incident = items[0];
    if (!incident) throw new Error('No triggered incident in the seed');
    const { user } = renderApp(`/incidents/${incident.id}`);
    const panel = await screen.findByRole('dialog', { name: incident.title });
    await within(panel).findByText("Your role can't change the status.");

    await user.keyboard('am');
    expect(requests).toHaveLength(0);
  });

  it('can be switched off, and stays off', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    await user.keyboard('?');
    const help = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.click(within(help).getByRole('checkbox', { name: /Single-key shortcuts/ }));
    await user.keyboard('{Escape}');

    await user.keyboard('j');
    expect(rowLinks()[0]).not.toHaveFocus();
    expect(screen.getByRole('searchbox', { name: 'Search incidents' })).not.toHaveAttribute('aria-keyshortcuts');

    cleanup();
    const next = renderApp();
    await screen.findByRole('table');
    await next.user.keyboard('j');
    expect(rowLinks()[0]).not.toHaveFocus();
    // Ctrl+K has a modifier, so it still works.
    await next.user.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
  });
});

describe('isTypingTarget', () => {
  it('treats text fields as typing but not checkboxes or buttons', () => {
    const make = (html: string) => {
      const host = document.createElement('div');
      host.innerHTML = html;
      return host.firstElementChild;
    };
    expect(isTypingTarget(make('<input type="search">'))).toBe(true);
    expect(isTypingTarget(make('<textarea></textarea>'))).toBe(true);
    expect(isTypingTarget(make('<select></select>'))).toBe(true);
    expect(isTypingTarget(make('<input type="checkbox">'))).toBe(false);
    expect(isTypingTarget(make('<button></button>'))).toBe(false);
  });
});
