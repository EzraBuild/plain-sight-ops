import { dataRows, expect, openList, test } from './fixtures';

test('keeps working through a real loss of connection and catches up afterwards', async ({ page, context }) => {
  await openList(page);
  const link = dataRows(page).filter({ hasText: 'Triggered' }).first().locator('a[data-incident-id]');
  const title = (await link.textContent()) ?? '';
  await link.click();
  const panel = page.getByRole('dialog', { name: title });
  await expect(panel.getByRole('button', { name: 'Acknowledge' })).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText("You're offline.", { exact: true })).toBeVisible();

  await panel.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(panel.locator('[aria-current="step"]')).toContainText('Acknowledged');
  await expect(page.getByText('1 change waiting to be sent when the connection is back.')).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText('Back online')).toBeVisible();
  await expect(page.getByText("You're offline.", { exact: true })).toBeHidden();
  // The audit trail comes from the server, so this shows the change really arrived.
  await expect(panel.getByText(/You changed the status from Triggered to Acknowledged/)).toBeVisible();
});

test('the Mock API panel can take the app offline and back', async ({ page }) => {
  await openList(page);
  const live = page.getByRole('banner').getByText(/(Live|Offline)$/);
  await expect(live).toHaveText(/Live$/);

  await page.getByRole('button', { name: 'Mock API controls' }).click();
  const offline = page.getByRole('checkbox', { name: 'No connection (offline)' });
  await offline.check();
  await expect(page.getByText("You're offline.", { exact: true })).toBeVisible();
  await expect(live).toHaveText(/Offline$/);

  await offline.uncheck();
  await expect(page.getByText("You're offline.", { exact: true })).toBeHidden();
  await expect(live).toHaveText(/Live$/);
});
