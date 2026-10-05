import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { fn } from 'storybook/test';
import { ActivityHeatmap } from './activity-heatmap';

const HOUR_MS = 60 * 60 * 1000;

/** A believable week: quieter at night, busier in working hours, one bad afternoon. */
function sampleWeek() {
  const start = Math.floor(Date.now() / HOUR_MS) * HOUR_MS - 167 * HOUR_MS;
  const counts = Array.from({ length: 168 }, (_, index) => {
    const hour = new Date(start + index * HOUR_MS).getHours();
    const base = hour >= 9 && hour <= 18 ? 3 : 1;
    const wobble = (index * 7919) % 5;
    return index > 140 && index < 146 ? 9 + wobble : Math.max(0, base + wobble - 2);
  });
  return { start: new Date(start).toISOString(), counts };
}

/**
 * New incidents per hour over 7 days. It's an ARIA grid with one tab stop:
 * the arrow keys move between hours and days, and Enter or Space chooses one.
 */
const meta = {
  title: 'Incidents/Activity heatmap',
  component: ActivityHeatmap,
  tags: ['autodocs'],
  args: { hourly: sampleWeek(), createdFrom: '', createdTo: '', onSelect: fn() },
} satisfies Meta<typeof ActivityHeatmap>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="max-w-xl">
      <ActivityHeatmap {...args} />
    </div>
  ),
};

function InteractiveHeatmap(props: ComponentProps<typeof ActivityHeatmap>) {
  const [range, setRange] = useState({ createdFrom: '', createdTo: '' });
  return (
    <div className="max-w-xl space-y-3">
      <ActivityHeatmap
        {...props}
        {...range}
        onSelect={(next) => {
          props.onSelect(next);
          setRange(next);
        }}
      />
      <p className="font-mono text-xs text-muted-foreground">
        {range.createdFrom ? `${range.createdFrom} to ${range.createdTo}` : 'No hour chosen'}
      </p>
    </div>
  );
}

/** Choosing a square selects that hour; choosing it again clears it. */
export const Interactive: Story = {
  render: (args) => <InteractiveHeatmap {...args} />,
};
