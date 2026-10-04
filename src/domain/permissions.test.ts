import { describe, expect, it } from 'vitest';
import { can, canAssignTo, canChangeStatusFrom, ROLES, type Permission } from './permissions';

const ALL: Permission[] = ['createIncident', 'addNote', 'changeStatus', 'reopen', 'assignSelf', 'assignAnyone', 'bulkChange'];

describe('permissions', () => {
  it('gives each role a strictly larger set than the one before it', () => {
    const granted = ROLES.map((role) => ALL.filter((permission) => can(role, permission)));
    expect(granted).toEqual([
      [],
      ['createIncident', 'addNote', 'changeStatus', 'assignSelf'],
      ALL,
    ]);
  });

  it('only lets admins reopen a resolved incident', () => {
    expect(canChangeStatusFrom('responder', 'triggered')).toBe(true);
    expect(canChangeStatusFrom('responder', 'resolved')).toBe(false);
    expect(canChangeStatusFrom('admin', 'resolved')).toBe(true);
    expect(canChangeStatusFrom('viewer', 'triggered')).toBe(false);
  });

  it('lets responders take an incident but not assign or unassign anyone else', () => {
    expect(canAssignTo('responder', 'me', 'me')).toBe(true);
    expect(canAssignTo('responder', 'someone-else', 'me')).toBe(false);
    expect(canAssignTo('responder', null, 'me')).toBe(false);
    expect(canAssignTo('admin', null, 'me')).toBe(true);
    expect(canAssignTo('viewer', 'me', 'me')).toBe(false);
  });
});
