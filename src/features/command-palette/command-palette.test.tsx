import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import type { Incident } from '@/api/schemas';
import { expectNoAxeViolations } from '@/test/axe';
import { renderApp } from '@/test/render-app';
import { matchesSearch } from './command-palette';

type User = ReturnType<typeof renderApp>['user'];

const palette = () => screen.findByRole('dialog', { name: 'Command palette' });
const queryPalette = () => screen.queryByRole('dialog', { name: 'Command palette' });

async function openPalette(user: User) {
  await user.keyboard('{Control>}k{/Control}');
  const dialog = await palette();
  expect(within(dialog).getByRole('combobox')).toHaveFocus();
  return dialog;
}

async function firstIncident(status: Incident['status']) {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: [status], pageSize: 10 });
  const incident = items[0];
  if (!incident) throw new Error(`No ${status} incident in the seed`);
  return incident;
}

describe('command palette', () => {
  it('opens with Ctrl+K or the header button, and closes with Escape', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    await openPalette(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(queryPalette()).not.toBeInTheDocument());

    const trigger = screen.getByRole('button', { name: 'Search or run a command' });
    expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    await user.click(trigger);
    await palette();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('returns focus to where Ctrl+K was pressed, not to the header button', async () => {
    const { user } = renderApp();
    const table = await screen.findByRole('table');
    const row = within(table).getAllByRole('link')[2];
    row?.focus();

    await openPalette(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(row).toHaveFocus());
  });

  it('opens the shortcuts dialog, which then also returns focus to the start', async () => {
    const { user } = renderApp();
    const table = await screen.findByRole('table');
    const row = within(table).getAllByRole('link')[0];
    row?.focus();

    const dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'keyboard shortcuts');
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.keyboard('{Escape}');

    await waitFor(() => expect(row).toHaveFocus());
  });

  it('finds incidents through the API and opens one over the list', async () => {
    const target = await firstIncident('investigating');
    const { user, currentUrl } = renderApp('/incidents?severity=critical');
    await screen.findByRole('table');

    const dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), target.id);
    await user.click(await within(dialog).findByRole('option', { name: new RegExp(target.title) }));

    await waitFor(() => expect(currentUrl()).toBe(`/incidents/${target.id}?severity=critical`));
    expect(await screen.findByRole('dialog', { name: target.title })).toBeInTheDocument();
    expect(queryPalette()).not.toBeInTheDocument();
  });

  it('acts on the open incident from the keyboard', async () => {
    const target = await firstIncident('triggered');
    const { user } = renderApp(`/incidents/${target.id}`);
    const panel = await screen.findByRole('dialog', { name: target.title });

    const dialog = await openPalette(user);
    expect(within(dialog).getByRole('group', { name: `Incident ${target.id}` })).toBeInTheDocument();
    await user.type(within(dialog).getByRole('combobox'), 'acknowledge');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Status changed to Acknowledged.')).toBeInTheDocument();
    expect(within(panel).getByRole('listitem', { current: 'step' })).toHaveTextContent('Acknowledged');
  });

  it('puts the cursor in the note box for "Add a note"', async () => {
    const target = await firstIncident('investigating');
    const { user } = renderApp(`/incidents/${target.id}`);
    const panel = await screen.findByRole('dialog', { name: target.title });

    const dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'add a note');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(within(panel).getByRole('textbox', { name: 'Add a note' })).toHaveFocus());
  });

  it('applies views and switches the theme', async () => {
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    let dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'needs ack');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered'));

    dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'dark');
    expect(within(dialog).getByRole('option', { name: 'Dark theme' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));

    dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'theme');
    expect(within(dialog).getByRole('option', { name: /^Dark theme\s*\(current\)$/ })).toBeInTheDocument();
  });

  it('offers a full list search when nothing else matches', async () => {
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    const dialog = await openPalette(user);
    await user.type(within(dialog).getByRole('combobox'), 'zzqx');
    await waitFor(() => expect(within(dialog).queryByText('Searching incidents')).not.toBeInTheDocument());

    expect(within(dialog).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Search the list for "zzqx"',
    ]);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(currentUrl()).toBe('/incidents?q=zzqx'));
  });

  it('has no accessibility violations while open', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');
    await openPalette(user);
    await expectNoAxeViolations();
  });
});

describe('matchesSearch', () => {
  it('needs every typed word somewhere in the label or keywords, in any order and case', () => {
    expect(matchesSearch('', 'Dark theme')).toBe(true);
    expect(matchesSearch('THEME dark', 'Dark theme')).toBe(true);
    expect(matchesSearch('dark mode', 'Dark theme', ['mode'])).toBe(true);
    expect(matchesSearch('dark light', 'Dark theme')).toBe(false);
  });
});
