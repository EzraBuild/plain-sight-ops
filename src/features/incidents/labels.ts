import type { IncidentSeverity, IncidentSortField, IncidentStatus, SortOrder } from '@/domain/incident';

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  triggered: 'Triggered',
  acknowledged: 'Acknowledged',
  investigating: 'Investigating',
  resolved: 'Resolved',
};

export const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const SORT_FIELD_LABELS: Record<IncidentSortField, string> = {
  updatedAt: 'Last updated',
  createdAt: 'Created',
  severity: 'Severity',
};

export function sortOrderLabel(field: IncidentSortField, order: SortOrder): string {
  if (field === 'severity') return order === 'desc' ? 'most severe first' : 'least severe first';
  return order === 'desc' ? 'newest first' : 'oldest first';
}

/** Verb for the button that moves an incident from one status to another. */
export function transitionLabel(from: IncidentStatus, to: IncidentStatus): string {
  if (from === 'resolved') return 'Reopen';
  switch (to) {
    case 'acknowledged':
      return 'Acknowledge';
    case 'investigating':
      return 'Start investigating';
    case 'resolved':
      return 'Resolve';
    case 'triggered':
      return 'Re-trigger';
  }
}
