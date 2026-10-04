/**
 * Who may do what. Shared by the UI, which only offers what the signed-in
 * role allows, and the mock server, which refuses anything else with a 403
 * the way a real backend would. Hiding a button is a convenience; the server
 * check is the one that counts.
 */
import type { IncidentStatus } from './incident';

export const ROLES = ['viewer', 'responder', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  | 'createIncident'
  | 'addNote'
  | 'changeStatus'
  | 'reopen'
  | 'assignSelf'
  | 'assignAnyone'
  | 'bulkChange';

const GRANTS: Record<Role, readonly Permission[]> = {
  viewer: [],
  responder: ['createIncident', 'addNote', 'changeStatus', 'assignSelf'],
  admin: ['createIncident', 'addNote', 'changeStatus', 'reopen', 'assignSelf', 'assignAnyone', 'bulkChange'],
};

export function can(role: Role, permission: Permission): boolean {
  return GRANTS[role].includes(permission);
}

/** Reopening a resolved incident is its own permission: only admins can undo a resolution. */
export function canChangeStatusFrom(role: Role, from: IncidentStatus): boolean {
  return can(role, 'changeStatus') && (from !== 'resolved' || can(role, 'reopen'));
}

/** Taking an incident yourself needs less than assigning it to someone else or unassigning it. */
export function canAssignTo(role: Role, assigneeId: string | null, selfId: string): boolean {
  return can(role, 'assignAnyone') || (assigneeId === selfId && can(role, 'assignSelf'));
}
