import type { Incident } from '@/api/schemas';
import type { IncidentStatus } from '@/domain/incident';

export interface Phase {
  status: Exclude<IncidentStatus, 'resolved'>;
  start: number;
  end: number;
}

export interface Lifecycle {
  /** Each stretch of time spent unresolved, oldest first. A reopened incident can repeat a status. */
  phases: Phase[];
  /** Total time per status across all its phases. */
  totals: Partial<Record<Phase['status'], number>>;
  /** Time spent unresolved in all: until resolution, or until now while still open. */
  duration: number;
  resolved: boolean;
}

/**
 * Works out how long an incident spent in each status from its audit trail.
 * Time while resolved doesn't count, and a reopen starts the clock again. The
 * current status comes from the incident itself, so an optimistic change
 * shows before its audit entry arrives from the server.
 */
export function incidentLifecycle(incident: Incident, now: number): Lifecycle {
  const changes = incident.activity
    .filter((entry) => entry.type === 'status_changed')
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const phases: Phase[] = [];
  let status: IncidentStatus = changes[0]?.from ?? incident.status;
  let start = Date.parse(incident.createdAt);

  const moveTo = (next: IncidentStatus, at: number) => {
    if (status !== 'resolved' && at > start) phases.push({ status, start, end: at });
    status = next;
    start = at;
  };

  for (const change of changes) moveTo(change.to, Date.parse(change.createdAt));
  // Changed optimistically and not in the audit trail yet.
  if (incident.status !== status) moveTo(incident.status, now);
  if (status !== 'resolved') moveTo(status, now);

  const totals: Lifecycle['totals'] = {};
  let duration = 0;
  for (const phase of phases) {
    totals[phase.status] = (totals[phase.status] ?? 0) + (phase.end - phase.start);
    duration += phase.end - phase.start;
  }
  return { phases, totals, duration, resolved: incident.status === 'resolved' };
}
