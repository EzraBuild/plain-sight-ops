import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from './button';

const meta = {
  title: 'Primitives/Button',
  component: Button,
  tags: ['autodocs'],
  args: { children: 'Create incident' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'ghost', 'danger'] },
    size: { control: 'inline-radio', options: ['sm', 'md'] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { variant: 'primary' } };

export const Secondary: Story = {};

export const Ghost: Story = { args: { variant: 'ghost', children: 'Clear all' } };

export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };

/** Disabled with a spinner while a request is in flight; aria-busy tells assistive tech. */
export const Loading: Story = { args: { variant: 'primary', isLoading: true, children: 'Creating incident' } };

export const WithIcon: Story = {
  args: { variant: 'primary' },
  render: (args) => (
    <Button {...args}>
      <Plus className="size-4" aria-hidden />
      New incident
    </Button>
  ),
};

/** The label is required: it becomes the accessible name and the tooltip. */
export const IconOnly: Story = {
  render: () => (
    <IconButton label="Delete the view">
      <Trash2 className="size-4" aria-hidden />
    </IconButton>
  ),
};
