import type { Meta, StoryObj } from '@storybook/react-vite';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '@/domain/incident';
import { SeverityBadge, StatusBadge } from './badges';

/** Every badge pairs an icon and a word with its color, so none relies on color alone. */
const meta = {
  title: 'Incidents/Badges',
  component: SeverityBadge,
  tags: ['autodocs'],
  args: { severity: 'critical' },
} satisfies Meta<typeof SeverityBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Severity: Story = {};

export const AllSeverities: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {INCIDENT_SEVERITIES.map((severity) => (
        <SeverityBadge key={severity} severity={severity} />
      ))}
    </div>
  ),
};

export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {INCIDENT_STATUSES.map((status) => (
        <StatusBadge key={status} status={status} />
      ))}
    </div>
  ),
};
