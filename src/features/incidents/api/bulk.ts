/**
 * Bulk status and assignee changes.
 *
 * The API has no bulk endpoint, so a bulk change runs the same per-incident
 * mutations as the detail panel. Every incident gets its optimistic update
 * straight away, its own version check and its own rollback if the server
 * rejects it, and the per-incident scope still keeps it in line with any
 * change made in the panel. On top of that the batch caps how many requests
 * run at once, reports one outcome for the whole batch and refetches once.
 */
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isApiError } from '@/api/errors';
import type { Incident, UserSummary } from '@/api/schemas';
import { canTransition, type IncidentStatus } from '@/domain/incident';
import { createLimiter, type Limiter } from '@/lib/async';
import { assigneeChangeOptions, sameUser, statusChangeOptions } from './mutations';
import { incidentKeys } from './query-keys';

/** Enough to finish a page of 100 quickly without flooding the server. */
const MAX_REQUESTS_AT_ONCE = 4;

export type BulkChange = { kind: 'status'; status: IncidentStatus } | { kind: 'assignee'; assignee: UserSummary | null };

export interface BulkFailure {
  id: string;
  error: unknown;
}

export interface BulkOutcome {
  succeeded: string[];
  failed: BulkFailure[];
}

function applies(incident: Incident, change: BulkChange): boolean {
  if (change.kind === 'assignee') return !sameUser(incident.assignee, change.assignee);
  return incident.status !== change.status && canTransition(incident.status, change.status);
}

/**
 * Splits a selection into the incidents a change applies to and the ones it
 * skips: already in that state, or a status move the workflow doesn't allow.
 */
export function planBulkChange(incidents: readonly Incident[], change: BulkChange) {
  return {
    targets: incidents.filter((incident) => applies(incident, change)),
    skipped: incidents.filter((incident) => !applies(incident, change)),
  };
}

/** A few words on why one incident in a batch failed, for the summary toast. */
export function describeBulkFailure(error: unknown): string {
  if (!isApiError(error)) return 'failed';
  if (error.isConflict) return 'changed by someone else';
  if (error.isNotFound) return 'no longer exists';
  if (error.isForbidden) return 'not allowed for your role';
  if (error.code === 'INVALID_STATUS_TRANSITION') return 'status change not allowed';
  if (error.kind === 'network' || error.kind === 'timeout') return "couldn't reach the server";
  return 'server error';
}

function runChange(queryClient: QueryClient, incidentId: string, change: BulkChange, limit: Limiter): Promise<unknown> {
  const cache = queryClient.getMutationCache();
  const settings = { batch: { limit } };
  // Built on the mutation cache rather than useMutation: one hook can't own a
  // variable number of mutations, and this way each one still counts as a
  // pending change to its incident.
  if (change.kind === 'status') {
    const options = queryClient.defaultMutationOptions(statusChangeOptions(queryClient, incidentId, settings));
    return cache.build(queryClient, options).execute({ status: change.status });
  }
  const options = queryClient.defaultMutationOptions(assigneeChangeOptions(queryClient, incidentId, settings));
  return cache.build(queryClient, options).execute({ assignee: change.assignee });
}

export interface BulkVariables {
  ids: readonly string[];
  change: BulkChange;
}

export function useBulkChange() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const mutation = useMutation({
    mutationKey: [...incidentKeys.all, 'bulk'],
    // Never rejects: each incident's outcome is in the result instead.
    mutationFn: async ({ ids, change }: BulkVariables): Promise<BulkOutcome> => {
      const limit = createLimiter(MAX_REQUESTS_AT_ONCE);
      let done = 0;
      setProgress({ done, total: ids.length });

      const results = await Promise.allSettled(
        ids.map(async (id) => {
          try {
            await runChange(queryClient, id, change, limit);
          } finally {
            done += 1;
            setProgress({ done, total: ids.length });
          }
        }),
      );

      const outcome: BulkOutcome = { succeeded: [], failed: [] };
      results.forEach((result, index) => {
        const id = ids[index];
        if (id === undefined) return;
        if (result.status === 'fulfilled') outcome.succeeded.push(id);
        else outcome.failed.push({ id, error: result.reason });
      });
      return outcome;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: incidentKeys.all }),
  });

  return { run: mutation.mutateAsync, isRunning: mutation.isPending, progress };
}
