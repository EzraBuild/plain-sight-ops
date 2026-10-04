import { dataRows, expect, openList, test } from './fixtures';

test('saves a view that is still there after a reload', async ({ page }) => {
  await openList(page, '?status=triggered&severity=critical');

  await page.getByRole('button', { name: /^Views/ }).click();
  await page.getByRole('textbox', { name: 'Save current view as' }).fill('Critical triage');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved the view "Critical triage"')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(/\/incidents$/);
  await page.reload();

  await page.getByRole('button', { name: /^Views/ }).click();
  await page.getByRole('button', { name: 'Critical triage', exact: true }).click();
  await expect(page).toHaveURL(/\/incidents\?status=triggered&severity=critical$/);
  await expect(page.getByRole('button', { name: 'Views, showing Critical triage' })).toBeVisible();
});

test('changes several incidents at once from the bulk action bar', async ({ page }) => {
  await openList(page, '?status=triggered&pageSize=10');
  const checkboxes = page.getByRole('checkbox', { name: /^Select INC-/ });
  const bar = page.getByRole('region', { name: 'Bulk actions' });

  for (const index of [0, 1, 2]) await checkboxes.nth(index).check();
  await expect(bar).toContainText('3 selected');

  await bar.getByRole('button', { name: 'Set status' }).click();
  await page.getByRole('menuitem', { name: /^Resolved, applies to 3 of 3$/ }).click();

  await expect(page.getByText('Moved 3 incidents to Resolved')).toBeVisible();
  await expect(bar).toBeHidden();
  await expect(page.getByRole('checkbox', { name: 'Select all incidents on this page' })).toBeFocused();
});

test('selects with the X key and clears the selection', async ({ page }) => {
  await openList(page, '?pageSize=10');
  const bar = page.getByRole('region', { name: 'Bulk actions' });

  await page.getByRole('table').locator('a[data-incident-id]').first().focus();
  await page.keyboard.press('x');
  await expect(bar).toContainText('1 selected');

  await bar.getByRole('button', { name: 'Clear selection' }).click();
  await expect(bar).toBeHidden();
});

test('finds and acts on incidents from the command palette', async ({ page }) => {
  await openList(page);
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  const id = (await dataRows(page).nth(4).locator('[data-incident-id]').getAttribute('data-incident-id')) ?? '';

  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette.getByRole('combobox')).toBeFocused();
  await page.keyboard.type(id);
  await expect(palette.getByRole('option').first()).toContainText(id);
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(new RegExp(`/incidents/${id}$`));
  const panel = page.getByRole('dialog').filter({ hasText: id });
  await expect(panel).toBeVisible();

  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('dark theme');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(palette).toBeHidden();
});
