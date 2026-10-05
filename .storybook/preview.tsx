import type { Preview } from '@storybook/react-vite';
import { useLayoutEffect, type ReactNode } from 'react';
import '../src/styles/index.css';

/** Applies the theme the way the app does: a `dark` class on the root element. */
function ThemeFrame({ theme, children }: { theme: string; children: ReactNode }) {
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  return <div className="min-h-dvh bg-background p-6 text-foreground">{children}</div>;
}

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Light or dark theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light' },
  decorators: [
    (Story, context) => (
      <ThemeFrame theme={String(context.globals.theme)}>
        <Story />
      </ThemeFrame>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    // Every story is checked with axe in the Accessibility panel; violations show as failures.
    a11y: { test: 'error' },
  },
};

export default preview;
