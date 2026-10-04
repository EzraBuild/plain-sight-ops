import { expect, test } from './fixtures';

// Runs in the "phone" project only (a Pixel 7 viewport with touch).

test('uses cards, fits the screen and keeps every feature reachable', async ({ page }) => {
  await page.goto('/incidents');
  const cards = page.getByRole('list', { name: 'Incidents' });
  await expect(cards.getByRole('listitem').first()).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBe(0);

  // The checkbox sits above the card's link, so tapping it selects instead of opening.
  await cards.getByRole('checkbox').first().tap();
  await expect(page.getByRole('region', { name: 'Bulk actions' })).toContainText('1 selected');
  await expect(page).toHaveURL(/\/incidents$/);
  await page.getByRole('button', { name: 'Clear selection' }).tap();

  const firstLink = cards.locator('a[data-incident-id]').first();
  const title = (await firstLink.textContent()) ?? '';
  await firstLink.tap();
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(page.getByRole('dialog', { name: title })).toBeHidden();

  await page.getByRole('button', { name: 'Search or run a command' }).tap();
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
});
