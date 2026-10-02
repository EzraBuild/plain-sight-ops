import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Runs axe against the rendered DOM. jsdom has no layout or computed colors,
 * so contrast is checked separately by `npm run check:contrast`. Every other rule runs.
 */
export async function expectNoAxeViolations(context: Element = document.body) {
  const results = await axe.run(context, { rules: { 'color-contrast': { enabled: false } } });
  const violations = results.violations.map(
    (violation) => `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).join(', ')})`,
  );
  expect(violations).toEqual([]);
}
