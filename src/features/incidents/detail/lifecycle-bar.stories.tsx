import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Incident, IncidentActivity } from '@/api/schemas';
import type { IncidentStatus } from '@/domain/incident';
import { LifecycleBar } from './lifecycle-bar';

const MINUTE = 60_000;
const actor = { id: 'usr-12', name: 'Maya Chen', email: 'maya@example.com' };

/** An incident created `ago` minutes ago that moved through `moves` ([from, to, minutes after creation]). */
function incident(status: IncidentStatus, ago: number, moves: [IncidentStatus, IncidentStatus, number][]): Incident {
  const created = Date.now() - ago * MINUTE;
  const activity: IncidentActivity[] = moves.map(([from, to, minute], index) => ({
    id: `act-${index}`,
    incidentId: 'INC-2190',
    type: 'status_changed',
    actor,
    from,
    to,
    createdAt: new Date(created + minute * MINUTE).toISOString(),
  }));
  return {
    id: 'INC-2190',
    title: 'Elevated 5xx error rate on data-pipeline',
    description: 'Error budget burn rate is 3x the sustainable level.',
    status,
    severity: 'high',
    service: 'data-pipeline',
    assignee: actor,
    createdAt: new Date(created).toISOString(),
    updatedAt: new Date(created).toISOString(),
    version: activity.length + 1,
    notes: [],
    activity,
  };
}

/** How long an incident spent in each status, from its audit trail. */
const meta = {
  title: 'Incidents/Time in each status',
  component: LifecycleBar,
  tags: ['autodocs'],
  args: {
    incident: incident('resolved', 600, [
      ['triggered', 'acknowledged', 12],
      ['acknowledged', 'investigating', 40],
      ['investigating', 'resolved', 190],
    ]),
  },
  render: (args) => (
    <div className="max-w-xl">
      <LifecycleBar {...args} />
    </div>
  ),
} satisfies Meta<typeof LifecycleBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resolved: Story = {};

/** Still open: the last stretch keeps growing. */
export const StillOpen: Story = {
  args: { incident: incident('investigating', 75, [['triggered', 'acknowledged', 5], ['acknowledged', 'investigating', 25]]) },
};

/** Time while resolved doesn't count, so "Investigating" appears twice in the bar. */
export const Reopened: Story = {
  args: {
    incident: incident('investigating', 300, [
      ['triggered', 'investigating', 10],
      ['investigating', 'resolved', 70],
      ['resolved', 'investigating', 200],
    ]),
  },
};
