import type { Meta, StoryObj } from '@storybook/react-vite';
import { CircleAlert, RefreshCw, SearchX } from 'lucide-react';
import { Button } from './button';
import { EmptyState, Notice, Skeleton, Spinner } from './feedback';

const meta = {
  title: 'Primitives/Feedback',
  component: Notice,
  tags: ['autodocs'],
  args: { tone: 'info', children: null },
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Notices: Story = {
  render: () => (
    <div className="max-w-3xl space-y-3">
      <Notice tone="info" decorated>
        <p>Your team made 3 changes that this list doesn&apos;t show yet.</p>
        <Button size="sm">
          <RefreshCw className="size-3.5" aria-hidden />
          Refresh list
        </Button>
      </Notice>
      <Notice tone="info">
        <p>You have view-only access: you can look at every incident, but not change them.</p>
      </Notice>
      <Notice tone="warning">
        <p>Couldn&apos;t refresh the list. Showing the last results that loaded.</p>
        <Button size="sm">Try again</Button>
      </Notice>
      <Notice tone="error">
        <p>Couldn&apos;t load this incident.</p>
      </Notice>
    </div>
  ),
};

export const Empty: Story = {
  render: () => (
    <div className="max-w-xl rounded-lg border bg-card">
      <EmptyState icon={SearchX} title="No incidents match your filters" action={<Button>Clear filters</Button>}>
        Try a different search term or remove some filters.
      </EmptyState>
    </div>
  ),
};

export const Failed: Story = {
  render: () => (
    <div className="max-w-xl rounded-lg border bg-card">
      <EmptyState
        role="alert"
        tone="error"
        icon={CircleAlert}
        title="Couldn't load incidents"
        action={
          <Button>
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </Button>
        }
      >
        The server took too long to respond. Please try again.
      </EmptyState>
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="max-w-xl space-y-3">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Loading incidents
      </p>
      <Skeleton className="h-3 w-48" />
      <Skeleton className="h-3 w-72" />
      <Skeleton className="h-3 w-64" />
    </div>
  ),
};
