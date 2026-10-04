import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '@/test/axe';
import { renderApp } from '@/test/render-app';

const HOUR_MS = 60 * 60 * 1000;

async function heatmap() {
  return screen.findByRole('grid', { name: /New incidents per hour over the last 7 days/ });
}

/** Squares with at least one incident, newest last. */
const busySquares = (grid: HTMLElement) =>
  within(grid)
    .getAllByRole('button')
    .filter((square) => !/: 0 new incidents$/.test(square.getAttribute('aria-label') ?? ''));

describe('activity heatmap', () => {
  it('filters the list to the hour you choose, and clears it when chosen again', async () => {
    const { user, currentUrl } = renderApp();
    const grid = await heatmap();
    const square = busySquares(grid).at(-1);
    if (!square) throw new Error('Expected at least one busy hour in the seed');

    await user.click(square);

    await waitFor(() => expect(currentUrl()).toMatch(/createdFrom=.+&createdTo=/));
    const params = new URL(currentUrl(), 'http://localhost').searchParams;
    const from = Date.parse(params.get('createdFrom') ?? '');
    expect(Date.parse(params.get('createdTo') ?? '') - from).toBe(HOUR_MS);
    expect(square).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('button', { name: /^Remove filter Created: / })).toBeInTheDocument();
    // The count in the square's label matches the filtered list.
    const count = Number(/: (\d+) new incident/.exec(square.getAttribute('aria-label') ?? '')?.[1]);
    expect(await screen.findByText(`${count} ${count === 1 ? 'incident' : 'incidents'}`)).toBeInTheDocument();

    await user.click(square);
    await waitFor(() => expect(currentUrl()).toBe('/incidents'));
  });

  it('is one tab stop that the arrow keys move around, and Enter chooses', async () => {
    const { user, currentUrl } = renderApp();
    const grid = await heatmap();
    const squares = within(grid).getAllByRole('button');
    expect(squares.filter((square) => square.tabIndex === 0)).toHaveLength(1);

    const start = squares.find((square) => square.tabIndex === 0);
    start?.focus();
    await user.keyboard('{ArrowLeft}');
    const moved = document.activeElement;
    expect(moved).not.toBe(start);
    expect(moved?.getAttribute('aria-label')).toMatch(/new incident/);
    await user.keyboard('{ArrowRight}');
    expect(start).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).not.toBe(start);

    await user.keyboard('{Enter}');
    await waitFor(() => expect(currentUrl()).toMatch(/createdFrom=/));
  });

  it('has no accessibility violations', async () => {
    renderApp();
    await heatmap();
    await expectNoAxeViolations();
  });
});
