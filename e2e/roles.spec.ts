import { dataRows, expect, openList, test } from './fixtures';

test.describe('as a viewer', () => {
  test.use({ mock: { role: 'viewer' } });

  test('can read everything but is offered no way to change it', async ({ page }) => {
    await openList(page);
    await expect(page.getByText(/You have view-only access/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'New incident' })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: /^Select/ })).toHaveCount(0);

    await dataRows(page).first().locator('a[data-incident-id]').click();
    const panel = page.getByRole('dialog');
    await expect(panel.getByText("Your role can't change the status.")).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Add a note' })).toHaveCount(0);
  });
});

test('switching role in the Mock API panel changes what is offered straight away', async ({ page }) => {
  await openList(page);
  await expect(page.getByRole('checkbox', { name: 'Select all incidents on this page' })).toBeVisible();

  await page.getByRole('button', { name: 'Mock API controls' }).click();
  await page.getByRole('combobox', { name: 'Your role' }).selectOption('responder');
  await page.keyboard.press('Escape');

  await expect(page.getByRole('banner').getByText('Responder')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^Select/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'New incident' })).toBeVisible();

  // The choice is saved with the other mock settings and survives a reload.
  await page.reload();
  await expect(page.getByRole('banner').getByText('Responder')).toBeVisible();
});
