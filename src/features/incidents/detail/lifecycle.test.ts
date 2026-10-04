import { describe, expect, it } from 'vitest';
import type { Incident, IncidentActivity } from '@/api/schemas';
import type { IncidentStatus } from '@/domain/incident';
import { incidentLifecycle } from './lifecycle';

const MINUTE = 60_000;
const T0 = Date.parse('2026-08-01T10:00:00.000Z');
const at = (minutes: number) => new Date(T0 + minutes * MINUTE).toISOString();
const actor = { id: 'usr-1', name: 'Maya Chen', email: 'maya@example.com' };

function incident(status: IncidentStatus, moves: [from: IncidentStatus, to: IncidentStatus, minute: number][]): Incident {
  const activity: IncidentActivity[] = moves.map(([from, to, minute], index) => ({
    id: `act-${index}`,
    incidentId: 'INC-1',
    type: 'status_changed',
    actor,
    from,
    to,
    createdAt: at(minute),
  }));
  return {
    id: 'INC-1',
    title: 'Checkout latency above SLO',
    description: 'p95 checkout latency has been above 2 s for ten minutes.',
    status,
    severity: 'high',
    service: 'checkout-web',
    assignee: null,
    createdAt: at(0),
    updatedAt: at(0),
    version: 1,
    notes: [],
    activity,
  };
}

describe('incidentLifecycle', () => {
  it('splits a resolved incident into the time spent in each status', () => {
    const lifecycle = incidentLifecycle(
      incident('resolved', [
        ['triggered', 'acknowledged', 5],
        ['acknowledged', 'investigating', 20],
        ['investigating', 'resolved', 80],
      ]),
      T0 + 500 * MINUTE,
    );

    expect(lifecycle.phases.map(({ status, start, end }) => [status, (end - start) / MINUTE, (start - T0) / MINUTE])).toEqual([
      ['triggered', 5, 0],
      ['acknowledged', 15, 5],
      ['investigating', 60, 20],
    ]);
    expect(lifecycle.duration).toBe(80 * MINUTE);
    expect(lifecycle.resolved).toBe(true);
  });

  it('keeps counting while the incident is open', () => {
    const lifecycle = incidentLifecycle(incident('acknowledged', [['triggered', 'acknowledged', 10]]), T0 + 45 * MINUTE);

    expect(lifecycle.totals).toEqual({ triggered: 10 * MINUTE, acknowledged: 35 * MINUTE });
    expect(lifecycle.duration).toBe(45 * MINUTE);
    expect(lifecycle.resolved).toBe(false);
  });

  it('leaves out time spent resolved before a reopen, and adds up repeated statuses', () => {
    const lifecycle = incidentLifecycle(
      incident('investigating', [
        ['triggered', 'investigating', 10],
        ['investigating', 'resolved', 40],
        ['resolved', 'investigating', 100],
      ]),
      T0 + 130 * MINUTE,
    );

    expect(lifecycle.phases.map((phase) => phase.status)).toEqual(['triggered', 'investigating', 'investigating']);
    expect(lifecycle.totals).toEqual({ triggered: 10 * MINUTE, investigating: 60 * MINUTE });
    expect(lifecycle.duration).toBe(70 * MINUTE);
  });

  it('shows an optimistic change before its audit entry arrives', () => {
    const lifecycle = incidentLifecycle(
      incident('resolved', [['triggered', 'acknowledged', 10]]),
      T0 + 30 * MINUTE,
    );

    expect(lifecycle.totals).toEqual({ triggered: 10 * MINUTE, acknowledged: 20 * MINUTE });
    expect(lifecycle.resolved).toBe(true);
  });
});
