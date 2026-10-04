import type { Page } from '@playwright/test';
import { dataRows, expect, openList, test } from './fixtures';

/** Opens the first triggered incident on the unfiltered list, so it stays on the list after it changes. */
async function openTriggeredIncident(page: Page) {
  await openList(page);
  const id = await dataRows(page)
    .filter({ hasText: 'Triggered' })
    .first()
    .locator('a[data-incident-id]')
    .getAttribute('data-incident-id');
  // Found by id, so the locator keeps pointing at this incident once it's no longer "Triggered".
  const link = page.locator(`a[data-incident-id="${id}"]`);
  const title = (await link.textContent()) ?? '';
  await link.click();
  const panel = page.getByRole('dialog', { name: title });
  await expect(panel).toBeVisible();
  return { link, panel };
}

test('works an incident in the side panel and returns focus to its row', async ({ page }) => {
  const { link, panel } = await openTriggeredIncident(page);
  const currentStep = panel.locator('[aria-current="step"]');
  await expect(currentStep).toContainText('Triggered');

  await panel.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(currentStep).toContainText('Acknowledged');
  await expect(page.getByText('Status changed to Acknowledged.')).toBeAttached();

  await panel.getByRole('button', { name: 'Assign to me' }).click();
  await expect(page.getByText('Assigned to Current User.')).toBeAttached();

  await panel.getByRole('textbox', { name: 'Add a note' }).fill('Rolled back the last deploy.');
  await panel.getByRole('button', { name: 'Add note' }).click();
  await expect(panel.getByText('Rolled back the last deploy.')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(link).toBeFocused();
  await expect(link.locator('xpath=ancestor::tr')).toContainText('Acknowledged');
});

test('opens straight from a link and survives a reload', async ({ page }) => {
  await openList(page);
  const id = await dataRows(page).first().locator('[data-incident-id]').getAttribute('data-incident-id');

  await page.goto(`/incidents/${id}`);
  await expect(page.getByRole('dialog')).toContainText(id ?? '');
  await page.reload();
  await expect(page.getByRole('dialog')).toContainText(id ?? '');
});

test.describe('when a teammate changed the incident first', () => {
  test.use({ mock: { conflictRate: 1 } });

  test('rolls the status back and says why', async ({ page }) => {
    const { panel } = await openTriggeredIncident(page);

    await panel.getByRole('button', { name: 'Acknowledge' }).click();

    await expect(page.getByText("Couldn't update the status")).toBeVisible();
    await expect(page.getByText(/Someone else changed this incident first/)).toBeVisible();
    await expect(panel.locator('[aria-current="step"]')).toContainText('Triggered');
  });
});
