import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

export { expect };

interface MockSettings {
  latency: { min: number; max: number };
  failureRate: number;
  conflictRate: number;
  simulateActivity: boolean;
  role: 'viewer' | 'responder' | 'admin';
}

/** No latency, failures or background activity, so runs are predictable. Tests opt into the rest. */
const QUIET_MOCK: MockSettings = {
  latency: { min: 0, max: 0 },
  failureRate: 0,
  conflictRate: 0,
  simulateActivity: false,
  role: 'admin',
};

interface Options {
  /** Changes to the mock API settings, applied before the app starts. */
  mock: Partial<MockSettings>;
  theme: 'light' | 'dark';
}

export const test = base.extend<Options>({
  mock: [{}, { option: true }],
  theme: ['light', { option: true }],

  page: async ({ page, mock, theme }, use) => {
    await page.addInitScript(
      ([settings, themeName]) => {
        // Once per tab, so a test can change settings in the app and then reload.
        if (sessionStorage.getItem('e2e.ready')) return;
        sessionStorage.setItem('e2e.ready', 'true');
        localStorage.setItem('plainsightops.mock-settings', JSON.stringify(settings));
        localStorage.setItem('plainsightops.theme', themeName);
      },
      [{ ...QUIET_MOCK, ...mock }, theme] as const,
    );

    // Any script error or console error fails the test. Chrome also logs every
    // 4xx and 5xx response, which some tests cause on purpose; those are skipped.
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
    });

    await use(page);
    expect(errors, 'errors in the browser console').toEqual([]);
  },
});

/** Opens the incident list and waits for the first page of results. */
export async function openList(page: Page, search = '') {
  await page.goto(`/incidents${search}`);
  await expect(page.locator('[data-incident-id]').first()).toBeVisible();
}

/** The table's body rows. */
export const dataRows = (page: Page) => page.getByRole('table').locator('tbody tr');

/** Fails with a readable list if axe finds WCAG 2.1 A or AA problems, contrast included. */
export async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const violations = results.violations.map(
    (violation) => `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).join(', ')})`,
  );
  expect(violations).toEqual([]);
}
