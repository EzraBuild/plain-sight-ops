/**
 * Pure incident domain rules, shared by the UI and the mock server so that
 * both sides agree on ordering, transitions and sort semantics.
 */

export const INCIDENT_STATUSES = ['triggered', 'acknowledged', 'investigating', 'resolved'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_SORT_FIELDS = ['updatedAt', 'createdAt', 'severity'] as const;
export type IncidentSortField = (typeof INCIDENT_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Higher weight = more severe, so `desc` reads naturally as "most severe first". */
export const SEVERITY_WEIGHT: Record<IncidentSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Allowed status moves. The four required transitions from the spec, plus
 * resolving straight from `triggered`/`acknowledged` for false alarms.
 */
export const STATUS_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  triggered: ['acknowledged', 'resolved'],
  acknowledged: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: ['investigating'],
};

export function canTransition(from: IncidentStatus, to: IncidentStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

export function isActiveStatus(status: IncidentStatus): boolean {
  return status !== 'resolved';
}

export const INCIDENT_FIELD_LIMITS = {
  title: { min: 5, max: 120 },
  description: { min: 20, max: 2000 },
  note: { max: 5000 },
  search: { max: 200 },
} as const;
