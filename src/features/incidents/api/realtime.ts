import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { API_BASE_PATH } from '@/api/client';
import { INCIDENT_EVENT_TYPES, incidentEventSchema, type IncidentEvent } from '@/api/schemas';
import { useOnline } from '@/lib/online';
import { hasPendingChanges, updateCachedIncident } from './cache';
import { isOptimisticNote } from './mutations';
import { incidentKeys } from './query-keys';

export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'offline' | 'unsupported';

/** Applies a server event to every cached copy of the incident it describes. */
export function applyIncidentEvent(queryClient: QueryClient, event: IncidentEvent): void {
  const { id } = event.incident;

  switch (event.type) {
    case 'incident.created':
      queryClient.setQueryData(incidentKeys.detail(id), event.incident);
      break;

    case 'incident.updated':
    case 'incident.assigned': {
      const changes = event.incident;
      updateCachedIncident(queryClient, id, (incident) =>
        changes.version > incident.version ? { ...incident, ...changes } : incident,
      );
      break;
    }

    case 'incident.note_added': {
      const { note } = event;
      updateCachedIncident(queryClient, id, (incident) => {
        if (incident.notes.some((existing) => existing.id === note.id)) return incident;
        // Our own note can arrive here before its POST response does. Swap the
        // optimistic copy for the saved note instead of showing both for a moment.
        const pending = incident.notes.findIndex(
          (existing) =>
            isOptimisticNote(existing) && existing.author.id === note.author.id && existing.message === note.message,
        );
        const notes = pending === -1 ? [...incident.notes, note] : incident.notes.toSpliced(pending, 1, note);
        return { ...incident, updatedAt: event.incident.updatedAt, notes };
      });
      break;
    }
  }

  // Events don't carry the audit trail, so refresh an open detail view, unless
  // the user has changes in flight that a refetch would overwrite.
  if (event.type !== 'incident.created' && !hasPendingChanges(queryClient, id)) {
    void queryClient.invalidateQueries({ queryKey: incidentKeys.detail(id) });
  }

  // A changed row may now belong under a different filter or sort position.
  // Mark lists stale without refetching so the table doesn't shift under the user.
  void queryClient.invalidateQueries({ queryKey: incidentKeys.lists(), refetchType: 'none' });
  // The overview only shows counts, which can't move under the user's cursor, so it refreshes right away.
  void queryClient.invalidateQueries({ queryKey: incidentKeys.stats() });
}

function parseEvent(data: unknown): IncidentEvent | undefined {
  if (typeof data !== 'string') return undefined;
  try {
    const parsed = incidentEventSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Subscribes to the incident event stream for as long as the component is
 * mounted. EventSource reconnects on its own; after a reconnect everything is
 * refetched because events may have been missed in the meantime. While the
 * app is offline the stream is closed, and it opens again on reconnect.
 */
export function useIncidentEvents(onEvent?: (event: IncidentEvent) => void): LiveStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>(() =>
    typeof EventSource === 'undefined' ? 'unsupported' : 'connecting',
  );
  const notify = useEffectEvent((event: IncidentEvent) => onEvent?.(event));
  const online = useOnline();

  useEffect(() => {
    if (typeof EventSource === 'undefined' || !online) return;

    const source = new EventSource(`${API_BASE_PATH}/incidents/events`);
    let hasConnected = false;

    const handleMessage = (message: MessageEvent) => {
      const event = parseEvent(message.data);
      if (!event) return;
      applyIncidentEvent(queryClient, event);
      notify(event);
    };

    INCIDENT_EVENT_TYPES.forEach((type) => source.addEventListener(type, handleMessage));
    source.onopen = () => {
      if (hasConnected) void queryClient.invalidateQueries({ queryKey: incidentKeys.all });
      hasConnected = true;
      setStatus('live');
    };
    source.onerror = () => setStatus(source.readyState === EventSource.CLOSED ? 'offline' : 'reconnecting');

    return () => source.close();
  }, [queryClient, online]);

  if (status === 'unsupported') return status;
  return online ? status : 'offline';
}
