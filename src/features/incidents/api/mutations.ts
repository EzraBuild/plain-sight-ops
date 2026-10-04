/**
 * Incident mutations with optimistic updates.
 *
 * Rollback is field-level rather than a whole-cache snapshot: a failed
 * change reverts only the field it touched, and only if that field still
 * holds the optimistic value. Two overlapping changes (say, a status change
 * and a reassignment) therefore can't undo each other.
 */
import { mutationOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { addIncidentNote, assignIncident, createIncident, updateIncidentStatus } from '@/api/endpoints';
import type { CreateIncidentRequest, Incident, IncidentNote, UserSummary } from '@/api/schemas';
import type { IncidentStatus } from '@/domain/incident';
import type { Limiter } from '@/lib/async';
import { createId } from '@/lib/id';
import { shouldRetry } from '@/lib/query-client';
import { CURRENT_USER } from '@/lib/session';
import { getCachedIncident, primeDetailFromList, reconcileIncident, updateCachedIncident } from './cache';
import { incidentKeys } from './query-keys';

const OPTIMISTIC_NOTE_PREFIX = 'optimistic-';

export function isOptimisticNote(note: IncidentNote): boolean {
  return note.id.startsWith(OPTIMISTIC_NOTE_PREFIX);
}

/**
 * Status and assignee changes to the same incident run one at a time, and
 * each sends the version cached when it actually starts. A quick
 * "acknowledge, then assign to me" never conflicts with itself, while edits
 * made by other users still come back as a 409.
 */
const incidentScope = (incidentId: string) => ({ id: `incident:${incidentId}` });

const cachedVersion = (queryClient: QueryClient, incidentId: string) =>
  getCachedIncident(queryClient, incidentId)?.version;

/** A response may arrive after a newer real-time event; never move backwards. */
const isAtLeastAsNew = (version: number, incident: Incident) => version >= incident.version;

export const sameUser = (a: UserSummary | null, b: UserSummary | null) => (a?.id ?? null) === (b?.id ?? null);

export interface IncidentChangeSettings {
  /**
   * Part of a bulk change. The batch caps how many requests run at once with
   * `limit`, reports the outcome once, and refetches once at the end, so the
   * single change skips its own error toast and refetch.
   */
  batch?: { limit: Limiter };
}

const runNow: Limiter = (task) => task();

export function statusChangeOptions(queryClient: QueryClient, incidentId: string, { batch }: IncidentChangeSettings = {}) {
  const limit = batch?.limit ?? runNow;
  return mutationOptions({
    mutationKey: [...incidentKeys.detail(incidentId), 'status'],
    scope: incidentScope(incidentId),
    meta: batch ? undefined : { errorTitle: "Couldn't update the status" },
    // The version is read when the request starts, not when it was queued.
    mutationFn: ({ status }: { status: IncidentStatus }) =>
      limit(() => updateIncidentStatus(incidentId, { status, version: cachedVersion(queryClient, incidentId) })),

    onMutate: async ({ status }) => {
      await queryClient.cancelQueries({ queryKey: incidentKeys.all });
      primeDetailFromList(queryClient, incidentId);
      const previous = getCachedIncident(queryClient, incidentId)?.status;
      updateCachedIncident(queryClient, incidentId, (incident) => ({ ...incident, status }));
      return { previous };
    },

    onError: (_error, { status }, context) => {
      const previous = context?.previous;
      if (!previous) return;
      updateCachedIncident(queryClient, incidentId, (incident) =>
        incident.status === status ? { ...incident, status: previous } : incident,
      );
    },

    onSuccess: (result) => {
      updateCachedIncident(queryClient, incidentId, (incident) =>
        isAtLeastAsNew(result.version, incident) ? { ...incident, ...result } : incident,
      );
    },

    onSettled: batch ? undefined : () => reconcileIncident(queryClient, incidentId),
  });
}

export function useUpdateIncidentStatus(incidentId: string) {
  const queryClient = useQueryClient();
  return useMutation(statusChangeOptions(queryClient, incidentId));
}

export function assigneeChangeOptions(queryClient: QueryClient, incidentId: string, { batch }: IncidentChangeSettings = {}) {
  const limit = batch?.limit ?? runNow;
  return mutationOptions({
    mutationKey: [...incidentKeys.detail(incidentId), 'assignee'],
    scope: incidentScope(incidentId),
    meta: batch ? undefined : { errorTitle: "Couldn't change the assignee" },
    mutationFn: ({ assignee }: { assignee: UserSummary | null }) =>
      limit(() =>
        assignIncident(incidentId, { assigneeId: assignee?.id ?? null, version: cachedVersion(queryClient, incidentId) }),
      ),

    onMutate: async ({ assignee }) => {
      await queryClient.cancelQueries({ queryKey: incidentKeys.all });
      primeDetailFromList(queryClient, incidentId);
      const incident = getCachedIncident(queryClient, incidentId);
      updateCachedIncident(queryClient, incidentId, (current) => ({ ...current, assignee }));
      return incident ? { previous: incident.assignee } : undefined;
    },

    onError: (_error, { assignee }, context) => {
      if (!context) return;
      updateCachedIncident(queryClient, incidentId, (incident) =>
        sameUser(incident.assignee, assignee) ? { ...incident, assignee: context.previous } : incident,
      );
    },

    // Take the server's fields but keep local notes, which may include optimistic ones.
    onSuccess: ({ assignee, updatedAt, version, activity }) => {
      updateCachedIncident(queryClient, incidentId, (incident) =>
        isAtLeastAsNew(version, incident) ? { ...incident, assignee, updatedAt, version, activity } : incident,
      );
    },

    onSettled: batch ? undefined : () => reconcileIncident(queryClient, incidentId),
  });
}

export function useAssignIncident(incidentId: string) {
  const queryClient = useQueryClient();
  return useMutation(assigneeChangeOptions(queryClient, incidentId));
}

/** Swaps the optimistic note for the saved one, in place, without duplicating it. */
function replaceOptimisticNote(notes: IncidentNote[], optimisticId: string, saved: IncidentNote): IncidentNote[] {
  const index = notes.findIndex((note) => note.id === optimisticId);
  // The real-time event got here first and already swapped it in (or a refetch did).
  if (index === -1) return notes.some((note) => note.id === saved.id) ? notes : [...notes, saved];
  // A real-time event may have added the saved note next to the optimistic one.
  return notes.toSpliced(index, 1, saved).filter((note, position) => note.id !== saved.id || position === index);
}

/**
 * Notes are append-only, so they don't share the status/assignee scope and
 * several can be in flight at once.
 */
export function useAddNote(incidentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...incidentKeys.detail(incidentId), 'notes'],
    meta: { errorTitle: "Couldn't add the note" },
    mutationFn: ({ message }: { message: string }) => addIncidentNote(incidentId, { message }),

    onMutate: async ({ message }) => {
      await queryClient.cancelQueries({ queryKey: incidentKeys.detail(incidentId) });
      primeDetailFromList(queryClient, incidentId);
      const note: IncidentNote = {
        id: `${OPTIMISTIC_NOTE_PREFIX}${createId()}`,
        incidentId,
        author: CURRENT_USER,
        message: message.trim(),
        createdAt: new Date().toISOString(),
      };
      updateCachedIncident(queryClient, incidentId, (incident) => ({ ...incident, notes: [...incident.notes, note] }));
      return { optimisticId: note.id };
    },

    onError: (_error, _variables, context) => {
      if (!context) return;
      updateCachedIncident(queryClient, incidentId, (incident) => ({
        ...incident,
        notes: incident.notes.filter((note) => note.id !== context.optimisticId),
      }));
    },

    onSuccess: (saved, _variables, context) => {
      updateCachedIncident(queryClient, incidentId, (incident) => ({
        ...incident,
        updatedAt: saved.createdAt > incident.updatedAt ? saved.createdAt : incident.updatedAt,
        notes: replaceOptimisticNote(incident.notes, context.optimisticId, saved),
      }));
    },

    onSettled: () => reconcileIncident(queryClient, incidentId),
  });
}

export interface CreateIncidentVariables {
  input: CreateIncidentRequest;
  /** One key per submission attempt; reuse it when retrying the same input. */
  idempotencyKey: string;
}

export function useCreateIncident() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...incidentKeys.all, 'create'],
    // No errorTitle: the create form shows its own error summary instead of a toast.
    mutationFn: ({ input, idempotencyKey }: CreateIncidentVariables) => createIncident(input, idempotencyKey),
    // Safe to retry: the idempotency key stops a retried request from creating a duplicate.
    retry: shouldRetry,

    onSuccess: (incident) => {
      queryClient.setQueryData(incidentKeys.detail(incident.id), incident);
      void queryClient.invalidateQueries({ queryKey: incidentKeys.lists() });
    },
  });
}
