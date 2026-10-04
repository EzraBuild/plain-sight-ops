import { expect, openList, test } from './fixtures';

test('filters the list to an hour chosen on the 7-day heatmap', async ({ page }) => {
  await openList(page);
  const grid = page.getByRole('grid', { name: /New incidents per hour over the last 7 days/ });
  const busy = grid.locator('button:not([aria-label$=": 0 new incidents"])');
  const square = busy.last();
  const count = Number(/: (\d+) new incident/.exec((await square.getAttribute('aria-label')) ?? '')?.[1]);

  await square.click();
  await expect(page).toHaveURL(/createdFrom=.+&createdTo=/);
  await expect(square).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Remove filter Created: / })).toBeVisible();
  await expect(page.getByText(`${count} ${count === 1 ? 'incident' : 'incidents'}`, { exact: true })).toBeVisible();
});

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
