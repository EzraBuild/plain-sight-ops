import { expect, test } from './fixtures';

test('validates the form, then opens the new incident once it is saved', async ({ page }) => {
  await page.goto('/incidents/new');
  const title = page.getByRole('textbox', { name: 'Title' });

  await page.getByRole('button', { name: 'Create incident' }).click();
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveAttribute('aria-invalid', 'true');

  await title.fill('Checkout latency above SLO');
  await page.getByRole('textbox', { name: 'Description' }).fill('p95 checkout latency has been above 2 s for ten minutes.');
  await page.getByRole('radio', { name: /^High/ }).check();
  await page.getByRole('combobox', { name: 'Service' }).selectOption('checkout-web');
  await page.getByRole('button', { name: 'Create incident' }).click();

  await expect(page).toHaveURL(/\/incidents\/INC-\d+$/);
  const panel = page.getByRole('dialog', { name: 'Checkout latency above SLO' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('High');
  await expect(page.getByText(/^INC-\d+ created$/)).toBeVisible();
});
