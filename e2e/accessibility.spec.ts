import { dataRows, expect, expectNoA11yViolations, openList, test } from './fixtures';

// A full axe scan of a busy page takes several seconds, more with many browsers running at once.
test.slow();

/**
 * axe in a real browser, in both themes. Its contrast check can't read the
 * oklch(... none) colors Tailwind's grays compute to and leaves those for
 * review, so contrast is covered by npm run check:contrast instead.
 */
for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ theme });

    test('the list, with incidents selected', async ({ page }) => {
      await openList(page);
      await page.getByRole('checkbox', { name: /^Select INC-/ }).first().check();
      await expect(page.getByRole('region', { name: 'Bulk actions' })).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('the detail panel', async ({ page }) => {
      await openList(page);
      await dataRows(page).first().locator('a[data-incident-id]').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test('the create form with errors showing', async ({ page }) => {
      await page.goto('/incidents/new');
      await page.getByRole('button', { name: 'Create incident' }).click();
      await expect(page.getByRole('textbox', { name: 'Title' })).toHaveAttribute('aria-invalid', 'true');
      await expectNoA11yViolations(page);
    });

    test('the views menu and the command palette', async ({ page }) => {
      await openList(page);
      await page.getByRole('button', { name: /^Views/ }).click();
      await expect(page.getByRole('dialog', { name: 'Views' })).toBeVisible();
      await expectNoA11yViolations(page);
      await page.keyboard.press('Escape');

      await page.keyboard.press('ControlOrMeta+k');
      await page.keyboard.type('memory');
      await expect(page.getByRole('dialog', { name: 'Command palette' }).getByRole('option').first()).toBeVisible();
      await expectNoA11yViolations(page);
    });
  });
}
