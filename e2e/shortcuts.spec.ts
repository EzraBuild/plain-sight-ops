import { expect, openList, test } from './fixtures';

test('works through the list and an incident with single-key shortcuts', async ({ page }) => {
  await openList(page, '?status=triggered');
  const links = page.getByRole('table').locator('a[data-incident-id]');

  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(links.nth(1)).toBeFocused();
  const title = (await links.nth(1).textContent()) ?? '';

  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: title });
  await expect(panel.getByRole('button', { name: 'Acknowledge' })).toBeVisible();

  await page.keyboard.press('a');
  await expect(panel.locator('[aria-current="step"]')).toContainText('Acknowledged');
  await page.keyboard.press('n');
  await expect(panel.getByRole('textbox', { name: 'Add a note' })).toBeFocused();
});

test('turns single-key shortcuts off from the "?" dialog', async ({ page }) => {
  await openList(page);

  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toBeVisible();
  await help.getByRole('checkbox', { name: /Single-key shortcuts/ }).uncheck();
  await page.keyboard.press('Escape');

  await page.keyboard.press('j');
  await expect(page.getByRole('table').locator('a[data-incident-id]').first()).not.toBeFocused();
});
