import type { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { fetchIncident } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import type { Incident, IncidentListResponse, IncidentNote } from '@/api/schemas';
import { createTestQueryClient } from '@/test/query';
import { applyIncidentEvent } from './realtime';
import { incidentKeys } from './query-keys';

const TEAMMATE = { id: 'usr-4', name: 'Daniel Brooks', email: 'daniel@example.com' };
const listKey = incidentKeys.list(DEFAULT_LIST_QUERY);

let queryClient: QueryClient;
let incident: Incident;

const detail = () => queryClient.getQueryData<Incident>(incidentKeys.detail(incident.id));
const listRow = () => queryClient.getQueryData<IncidentListResponse>(listKey)?.items[0];

beforeEach(async () => {
  queryClient = createTestQueryClient();
  incident = await fetchIncident('INC-1042');
  queryClient.setQueryData(incidentKeys.detail(incident.id), incident);
  queryClient.setQueryData<IncidentListResponse>(listKey, {
    items: [incident],
    page: 1,
    pageSize: 25,
    total: 1,
    totalPages: 1,
  });
});

describe('applyIncidentEvent', () => {
  it('applies a newer change to the detail and every list containing the incident', () => {
    applyIncidentEvent(queryClient, {
      type: 'incident.assigned',
      actor: TEAMMATE,
      incident: { id: incident.id, assignee: TEAMMATE, updatedAt: new Date().toISOString(), version: incident.version + 1 },
    });

    expect(detail()?.assignee).toEqual(TEAMMATE);
    expect(listRow()?.assignee).toEqual(TEAMMATE);
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

  it('ignores events that are not newer than the cached version', () => {
    applyIncidentEvent(queryClient, {
      type: 'incident.updated',
      actor: TEAMMATE,
      incident: { id: incident.id, status: 'resolved', updatedAt: incident.updatedAt, version: incident.version },
    });

    expect(detail()?.status).toBe(incident.status);
  });

  it('adds a note only once even if the event is delivered twice', () => {
    const note: IncidentNote = {
      id: 'note-99999',
      incidentId: incident.id,
      author: TEAMMATE,
      message: 'Failover complete.',
      createdAt: new Date().toISOString(),
    };
    const event = {
      type: 'incident.note_added' as const,
      actor: TEAMMATE,
      incident: { id: incident.id, updatedAt: note.createdAt },
      note,
    };

    applyIncidentEvent(queryClient, event);
    applyIncidentEvent(queryClient, event);

    expect(detail()?.notes.filter((n) => n.id === note.id)).toHaveLength(1);
  });

  it('swaps our own optimistic note for the saved one instead of showing both', () => {
    const me = { id: 'usr-current', name: 'Current User', email: 'current.user@example.com' };
    const optimistic: IncidentNote = {
      id: 'optimistic-abc',
      incidentId: incident.id,
      author: me,
      message: 'Rolled back the last deploy.',
      createdAt: new Date().toISOString(),
    };
    queryClient.setQueryData<Incident>(incidentKeys.detail(incident.id), { ...incident, notes: [...incident.notes, optimistic] });
    const saved: IncidentNote = { ...optimistic, id: 'note-12345' };

    applyIncidentEvent(queryClient, {
      type: 'incident.note_added',
      actor: me,
      incident: { id: incident.id, updatedAt: saved.createdAt },
      note: saved,
    });

    const notes = detail()?.notes.filter((n) => n.message === saved.message) ?? [];
    expect(notes.map((n) => n.id)).toEqual(['note-12345']);
  });

  it('caches newly created incidents for instant opening', () => {
    const created: Incident = { ...incident, id: 'INC-9999', notes: [], activity: [] };
    applyIncidentEvent(queryClient, { type: 'incident.created', actor: TEAMMATE, incident: created });

    expect(queryClient.getQueryData(incidentKeys.detail('INC-9999'))).toEqual(created);
  });
});
