import type { Meta, StoryObj } from '@storybook/react-vite';
import { CornerMarks, DotField, Hatch } from './decor';
import { Eyebrow } from './feedback';

/**
 * The card details used on the overview: corner brackets, a //// hatch that
 * fades out from the top corner, and a dot field whose squares keep lighting
 * up and fading. Toggle reduced motion in your OS to see the dots stop.
 */
const meta = {
  title: 'Primitives/Card details',
  component: DotField,
  tags: ['autodocs'],
  args: { seed: 1 },
} satisfies Meta<typeof DotField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OverviewCard: Story = {
  render: ({ seed }) => (
    <div className="relative isolate w-72 rounded-lg border bg-card p-4">
      <Hatch className="-z-10" />
      <DotField seed={seed} className="-z-10" />
      <CornerMarks />
      <Eyebrow as="h3">Open</Eyebrow>
      <p className="mt-2 text-2xl font-medium tracking-tight tabular-nums">148</p>
      <p className="mt-3 text-xs text-muted-foreground">12 critical, 28 high</p>
    </div>
  ),
};

export const EachPiece: Story = {
  render: ({ seed }) => (
    <div className="flex flex-wrap gap-6">
      {[
        { label: 'Corner brackets', piece: <CornerMarks /> },
        { label: 'Hatch', piece: <Hatch /> },
        { label: 'Dot field', piece: <DotField seed={seed} /> },
      ].map(({ label, piece }) => (
        <figure key={label} className="relative isolate h-32 w-56 rounded-lg border bg-card">
          {piece}
          <figcaption className="absolute top-3 left-3 font-mono text-[11px] tracking-widest text-muted-foreground uppercase">
            {label}
          </figcaption>
        </figure>
      ))}
    </div>
  ),
};
