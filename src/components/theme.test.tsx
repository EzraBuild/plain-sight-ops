import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/render-app';

const html = () => document.documentElement;

describe('theme toggle', () => {
  it('switches between light and dark from the header and remembers the choice', async () => {
    const { user } = renderApp();
    const toggle = await screen.findByRole('button', { name: 'Toggle theme' });

    await user.click(toggle);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));

    await waitFor(() => expect(html()).toHaveClass('dark'));
    expect(localStorage.getItem('plainsightops.theme')).toBe('dark');

    await user.click(toggle);
    expect(await screen.findByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: 'Light' }));

    await waitFor(() => expect(html()).not.toHaveClass('dark'));
    expect(localStorage.getItem('plainsightops.theme')).toBe('light');
  });

  it('starts from the saved theme', async () => {
    localStorage.setItem('plainsightops.theme', 'dark');
    renderApp();

    await screen.findByRole('button', { name: 'Toggle theme' });
    expect(html()).toHaveClass('dark');
  });

  it('follows the operating system setting by default', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderApp();

    await screen.findByRole('button', { name: 'Toggle theme' });
    expect(html()).toHaveClass('dark');
  });
});
