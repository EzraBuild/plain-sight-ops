import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchSession } from '@/api/endpoints';
import type { IncidentStatus } from '@/domain/incident';
import { can, canAssignTo, canChangeStatusFrom, type Role } from '@/domain/permissions';

export const sessionKeys = { session: ['session'] as const };

export const ROLE_LABELS: Record<Role, string> = {
  viewer: 'Viewer',
  responder: 'Responder',
  admin: 'Admin',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  viewer: 'Can look at everything but change nothing.',
  responder: 'Can work incidents, take them and add notes. Only admins reopen, reassign or change in bulk.',
  admin: 'Can do everything.',
};

/** Who is signed in. Asked once; it changes only when the role is switched, which refetches it. */
export function useSession() {
  return useQuery({
    queryKey: sessionKeys.session,
    queryFn: ({ signal }) => fetchSession(signal),
    staleTime: Infinity,
  });
}

/**
 * What the signed-in user may do, for deciding which controls to show. Until
 * the session has loaded nothing that changes data is offered, so a control
 * never appears and then vanishes. The server checks every change regardless.
 */
export function usePermissions() {
  const { data } = useSession();
  return useMemo(() => {
    const role: Role = data?.role ?? 'viewer';
    const userId = data?.user.id;
    return {
      role: data?.role,
      canCreate: can(role, 'createIncident'),
      canAddNote: can(role, 'addNote'),
      canChangeStatus: can(role, 'changeStatus'),
      canBulkChange: can(role, 'bulkChange'),
      canChangeStatusFrom: (from: IncidentStatus) => canChangeStatusFrom(role, from),
      canAssignTo: (assigneeId: string | null) => userId !== undefined && canAssignTo(role, assigneeId, userId),
    };
  }, [data]);
}

export type Permissions = ReturnType<typeof usePermissions>;
