import { expect, openList, test } from './fixtures';

test('filters the list from the overview and keeps its numbers current', async ({ page }) => {
  await openList(page);
  const overview = page.getByRole('region', { name: 'Overview' });
  const needsAck = overview.getByRole('button', { name: 'Needs acknowledgement' });
  // By id rather than role: while the panel is open the rest of the page is aria-hidden.
  const count = page.locator(`[id='${await needsAck.getAttribute('aria-describedby')}']`);
  const before = Number(await count.textContent());

  await needsAck.click();
  await expect(page).toHaveURL(/\/incidents\?status=triggered$/);
  await expect(needsAck).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(`${before} incidents`)).toBeVisible();

  await page.getByRole('table').locator('a[data-incident-id]').first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Acknowledge' }).click();
  await expect(count).toHaveText(String(before - 1));
});
