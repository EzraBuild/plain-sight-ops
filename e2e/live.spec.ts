import { expect, openList, test } from './fixtures';

test.use({ mock: { simulateActivity: true } });

test('connects to live updates through the mock service worker', async ({ page }) => {
  await openList(page);
  // The event stream is served by the same service worker as the rest of the mock API.
  await expect(page.getByRole('banner').getByText(/Live$/)).toBeVisible();
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
});
