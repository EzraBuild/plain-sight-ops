import type { StorybookConfig } from '@storybook/react-vite';

/** Uses the app's own vite.config.ts, so Tailwind and the @/ alias work in stories too. */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: { name: '@storybook/react-vite', options: {} },
};

export default config;
