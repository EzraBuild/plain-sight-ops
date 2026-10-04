import { dataRows, expect, openList, test } from './fixtures';

test('keeps search, filters and paging in the URL across reloads', async ({ page }) => {
  await openList(page);
  await expect(page.getByText('1,200 incidents')).toBeVisible();
  await expect(dataRows(page)).toHaveCount(25);

  await page.getByRole('button', { name: 'Status filter' }).click();
  // click, not check(): the box follows the URL, which updates a moment after the click.
  await page.getByRole('checkbox', { name: 'Triggered' }).click();
  await expect(page.getByRole('checkbox', { name: 'Triggered' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/incidents\?status=triggered$/);

  await page.getByRole('searchbox', { name: 'Search incidents' }).fill('payments');
  await expect(page).toHaveURL(/\/incidents\?q=payments&status=triggered$/);
  // The previous results stay on screen until the new ones arrive, so wait (with retries) until
  // no row is left that doesn't match, rather than checking a snapshot of the rows.
  await expect(dataRows(page).first()).toBeVisible();
  await expect(dataRows(page).filter({ hasNotText: 'Triggered' })).toHaveCount(0);
  await expect(dataRows(page).filter({ hasNotText: /payments/i })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search incidents' })).toHaveValue('payments');
  await expect(page.getByRole('button', { name: 'Status filter, 1 selected' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter Status: Triggered' })).toBeVisible();

  // Typing replaced the history entry instead of adding one, so Back undoes the filter.
  await page.goBack();
  await expect(page).toHaveURL(/\/incidents$/);
});

test('pages through the results and changes the page size', async ({ page }) => {
  await openList(page);
  const firstId = await dataRows(page).first().locator('[data-incident-id]').getAttribute('data-incident-id');

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText('Page 2 of 48')).toBeVisible();
  await expect(dataRows(page).first().locator('[data-incident-id]')).not.toHaveAttribute('data-incident-id', firstId ?? '');

  await page.getByLabel('Rows per page').selectOption('100');
  await expect(page).toHaveURL(/pageSize=100/);
  await expect(page).not.toHaveURL(/page=2/);
  await expect(dataRows(page)).toHaveCount(100);

  // The select is wide enough to show all three digits.
  const fits = await page
    .getByLabel('Rows per page')
    .evaluate((select: HTMLSelectElement) => select.clientWidth >= 80 && select.value === '100');
  expect(fits).toBe(true);
});

test('moves between rows with the arrow keys and opens one with Enter', async ({ page }) => {
  await openList(page);
  const links = page.getByRole('table').locator('a[data-incident-id]');

  await links.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  const title = await links.nth(1).textContent();

  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: title ?? '' })).toBeVisible();
});
