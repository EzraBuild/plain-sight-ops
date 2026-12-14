import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { expectNoAxeViolations } from '@/test/axe';
import { renderApp } from '@/test/render-app';
import { MAX_SAVED_VIEWS, saveView, toViewQuery } from './saved-views';

const STORAGE_KEY = 'plainsightops.saved-views';
const query = (overrides: Partial<typeof DEFAULT_LIST_QUERY> = {}) => toViewQuery({ ...DEFAULT_LIST_QUERY, ...overrides });

async function openViews(user: ReturnType<typeof renderApp>['user']) {
  await user.click(await screen.findByRole('button', { name: /^Views/ }));
  return screen.findByRole('dialog', { name: 'Views' });
}

describe('saved views', () => {
  it('applies a suggested view and shows it as the current one', async () => {
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    const menu = await openViews(user);
    await user.click(within(menu).getByRole('button', { name: 'Needs acknowledgement' }));

    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered'));
    expect(screen.queryByRole('dialog', { name: 'Views' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Views, showing Needs acknowledgement' })).toHaveFocus();
  });

  it('saves the current filters under a name and brings them back later', async () => {
    const { user, currentUrl } = renderApp('/incidents?status=triggered&severity=critical&sort=severity');
    await screen.findByRole('table');

    let menu = await openViews(user);
    expect(within(menu).getByText(/Save the filters you use often/)).toBeInTheDocument();
    await user.type(within(menu).getByRole('textbox', { name: 'Save current view as' }), 'Critical triage');
    await user.click(within(menu).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved the view "Critical triage"')).toBeInTheDocument();
    const saved = within(menu).getByRole('list', { name: 'Your views' });
    expect(within(saved).getByRole('button', { name: 'Critical triage' })).toHaveAttribute('aria-current', 'true');
    expect(within(saved).getByRole('button', { name: 'Critical triage' })).toHaveAccessibleDescription(
      'Triggered, Critical. Severity, most severe first',
    );
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents?sort=severity'));

    menu = await openViews(user);
    await user.click(within(menu).getByRole('button', { name: 'Critical triage' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered&severity=critical&sort=severity'));

    // Still there after the app starts again.
    cleanup();
    const { user: nextUser } = renderApp();
    menu = await openViews(nextUser);
    expect(within(menu).getByRole('list', { name: 'Your views' })).toHaveTextContent('Critical triage');
  });

  it('updates a view saved again under the same name', async () => {
    saveView('Payments', query({ q: 'payments' }));
    const { user } = renderApp('/incidents?q=checkout');
    await screen.findByRole('table');

    const menu = await openViews(user);
    await user.type(within(menu).getByRole('textbox', { name: 'Save current view as' }), 'payments');
    await user.click(within(menu).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Updated the view "payments"')).toBeInTheDocument();
    const saved = within(menu).getByRole('list', { name: 'Your views' });
    expect(within(saved).getAllByRole('listitem')).toHaveLength(1);
    expect(saved).toHaveTextContent('"checkout"');
  });

  it('explains why a view could not be saved', async () => {
    const { user } = renderApp();
    await screen.findByRole('table');

    const menu = await openViews(user);
    await user.click(within(menu).getByRole('button', { name: 'Save' }));

    const name = within(menu).getByRole('textbox', { name: 'Save current view as' });
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Enter a name for the view.');
    expect(name).toHaveFocus();
  });

  it('deletes a view, keeps focus in the menu and can undo the delete', async () => {
    saveView('First', query({ status: ['triggered'] }));
    saveView('Second', query({ severity: ['low'] }));
    const { user } = renderApp();
    await screen.findByRole('table');

    const menu = await openViews(user);
    await user.click(within(menu).getByRole('button', { name: 'Delete the view First' }));

    const saved = within(menu).getByRole('list', { name: 'Your views' });
    expect(saved).not.toHaveTextContent('First');
    expect(within(saved).getByRole('button', { name: 'Second' })).toHaveFocus();

    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(saved).getAllByRole('listitem')[0]).toHaveTextContent('First'));
  });

  it('ignores stored views that are corrupt and drops filters it does not recognize', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ id: 'v1', name: 'Old view', search: 'status=triggered,bogus&severity=nope&sort=madeup' }]),
    );
    const { user, currentUrl } = renderApp();
    await screen.findByRole('table');

    const menu = await openViews(user);
    await user.click(within(menu).getByRole('button', { name: 'Old view' }));
    await waitFor(() => expect(currentUrl()).toBe('/incidents?status=triggered'));

    localStorage.setItem(STORAGE_KEY, '{not json');
    cleanup();
    const { user: nextUser } = renderApp();
    const next = await openViews(nextUser);
    expect(within(next).queryByRole('list', { name: 'Your views' })).not.toBeInTheDocument();
  });

  it('has no accessibility violations with the menu open', async () => {
    saveView('Mine', query({ q: 'database' }));
    const { user } = renderApp();
    await screen.findByRole('table');
    await openViews(user);
    await expectNoAxeViolations();
  });
});

describe('saveView', () => {
  it('trims names and limits how many views can be saved', () => {
    expect(saveView('   ', query())).toEqual({ ok: false, error: 'Enter a name for the view.' });

    for (let index = 0; index < MAX_SAVED_VIEWS; index += 1) {
      expect(saveView(` View ${index} `, query({ q: `term ${index}` })).ok).toBe(true);
    }
    expect(saveView('One too many', query())).toEqual({
      ok: false,
      error: `You can save up to ${MAX_SAVED_VIEWS} views. Delete one first.`,
    });
    // Replacing an existing view still works at the limit.
    expect(saveView('view 0', query({ q: 'replaced' }))).toMatchObject({ ok: true, replaced: true });
  });
});
