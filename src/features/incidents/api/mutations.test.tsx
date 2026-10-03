import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { createIncidentRequestSchema, type Incident } from '@/api/schemas';
import type { IncidentStatus } from '@/domain/incident';
import { CURRENT_USER } from '@/lib/session';
import * as db from '@/mocks/db';
import { DEFAULT_INCIDENT_COUNT } from '@/mocks/seed';
import { configureMock } from '@/mocks/settings';
import { server } from '@/test/msw-server';
import { createQueryWrapper } from '@/test/query';
import { isOptimisticNote, useAddNote, useAssignIncident, useCreateIncident, useUpdateIncidentStatus } from './mutations';
import { useIncidentDetail } from './queries';
import { incidentKeys } from './query-keys';

const MAYA = { id: 'usr-12', name: 'Maya Chen', email: 'maya@example.com' };
const OMAR = { id: 'usr-18', name: 'Omar Hassan', email: 'omar@example.com' };

async function findIncident(status: IncidentStatus): Promise<Incident> {
  const [incident] = (await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: [status], pageSize: 1 })).items;
  if (!incident) throw new Error(`No ${status} incident in the seed`);
  return incident;
}

/** Holds matching requests briefly before the real handler answers, so optimistic state is observable. */
function slowDown(method: 'patch' | 'post', path: string, ms = 200) {
  server.use(
    http[method](path, async () => {
      await delay(ms);
    }),
  );
}

async function renderIncident(incidentId: string) {
  const { wrapper, queryClient } = createQueryWrapper();
  const hook = renderHook(
    () => ({
      detail: useIncidentDetail(incidentId),
      updateStatus: useUpdateIncidentStatus(incidentId),
      assign: useAssignIncident(incidentId),
      addNote: useAddNote(incidentId),
    }),
    { wrapper },
  );
  await waitFor(() => expect(hook.result.current.detail.isSuccess).toBe(true));
  return { ...hook, queryClient };
}

describe('changes made while the detail request is still loading', () => {
  /**
   * Opens an incident from list data, with its own detail request held back
   * for a second. The detail and the mutations live in separate components,
   * as in the app, so a mutation re-rendering itself doesn't re-render the view.
   */
  async function renderFromList(status: IncidentStatus) {
    const incident = await findIncident(status);
    server.use(
      http.get('/api/incidents/:incidentId', async () => {
        await delay(1000);
      }),
    );
    const { wrapper, queryClient } = createQueryWrapper();
    const listQuery = { ...DEFAULT_LIST_QUERY, q: incident.id };
    queryClient.setQueryData(incidentKeys.list(listQuery), await fetchIncidents(listQuery));

    const view = renderHook(() => useIncidentDetail(incident.id), { wrapper });
    const controls = renderHook(
      () => ({ updateStatus: useUpdateIncidentStatus(incident.id), addNote: useAddNote(incident.id) }),
      { wrapper },
    );
    expect(view.result.current.isPlaceholderData).toBe(true);
    return { view, controls, queryClient };
  }

  /** Lets in-flight requests finish so they can't change the next test's data. */
  async function settle(queryClient: QueryClient) {
    await waitFor(() => expect(queryClient.isMutating() + queryClient.isFetching()).toBe(0));
  }

  it('shows a status change straight away', async () => {
    slowDown('patch', '/api/incidents/:incidentId/status', 1000);
    const { view, controls, queryClient } = await renderFromList('triggered');

    act(() => controls.result.current.updateStatus.mutate({ status: 'acknowledged' }));

    await waitFor(() => expect(view.result.current.data?.status).toBe('acknowledged'));
    expect(controls.result.current.updateStatus.isPending).toBe(true);
    await settle(queryClient);
  });

  it('shows a new note straight away', async () => {
    slowDown('post', '/api/incidents/:incidentId/notes', 1000);
    const { view, controls, queryClient } = await renderFromList('investigating');

    act(() => controls.result.current.addNote.mutate({ message: 'Checking the load balancer.' }));

    await waitFor(() => expect(view.result.current.data?.notes.at(-1)?.message).toBe('Checking the load balancer.'));
    expect(controls.result.current.addNote.isPending).toBe(true);
    await settle(queryClient);
  });
});

describe('useUpdateIncidentStatus', () => {
  it('shows the new status before the server answers, then adopts the server version', async () => {
    const incident = await findIncident('triggered');
    slowDown('patch', '/api/incidents/:incidentId/status');
    const { result } = await renderIncident(incident.id);

    act(() => result.current.updateStatus.mutate({ status: 'acknowledged' }));

    await waitFor(() => expect(result.current.detail.data?.status).toBe('acknowledged'));
    expect(result.current.updateStatus.isPending).toBe(true);

    await waitFor(() => expect(result.current.updateStatus.isSuccess).toBe(true));
    expect(result.current.detail.data).toMatchObject({ status: 'acknowledged', version: incident.version + 1 });
  });

  it('rolls back and reloads when another user changed the incident first', async () => {
    configureMock({ conflictRate: 1 });
    const incident = await findIncident('triggered');
    const { result } = await renderIncident(incident.id);

    act(() => result.current.updateStatus.mutate({ status: 'acknowledged' }));

    await waitFor(() => expect(result.current.updateStatus.isError).toBe(true));
    expect(result.current.updateStatus.error).toMatchObject({ isConflict: true });
    expect(result.current.detail.data?.status).toBe('triggered');
    // The other user's edit bumped the version; the refetch picks it up.
    await waitFor(() => expect(result.current.detail.data?.version).toBe(incident.version + 1));
  });

  it('reverts only its own field when it fails alongside a reassignment', async () => {
    const incident = await findIncident('triggered');
    const newAssignee = incident.assignee?.id === MAYA.id ? OMAR : MAYA;
    server.use(
      http.patch('/api/incidents/:incidentId/status', async () => {
        await delay(100);
        return HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'Server error' }, { status: 500 });
      }),
    );
    const { result } = await renderIncident(incident.id);

    act(() => {
      result.current.updateStatus.mutate({ status: 'acknowledged' });
      result.current.assign.mutate({ assignee: newAssignee });
    });

    await waitFor(() =>
      expect(result.current.detail.data).toMatchObject({ status: 'acknowledged', assignee: { id: newAssignee.id } }),
    );
    await waitFor(() => expect(result.current.assign.isSuccess).toBe(true));
    expect(result.current.updateStatus.isError).toBe(true);
    expect(result.current.detail.data).toMatchObject({ status: 'triggered', assignee: { id: newAssignee.id } });
  });
});

describe('useAssignIncident', () => {
  it('assigns and unassigns optimistically', async () => {
    const incident = await findIncident('investigating');
    slowDown('patch', '/api/incidents/:incidentId/assignee');
    const { result } = await renderIncident(incident.id);

    act(() => result.current.assign.mutate({ assignee: null }));
    await waitFor(() => expect(result.current.detail.data?.assignee).toBeNull());
    expect(result.current.assign.isPending).toBe(true);
    await waitFor(() => expect(result.current.assign.isSuccess).toBe(true));
    expect(result.current.detail.data?.assignee).toBeNull();
  });
});

describe('useAddNote', () => {
  it('appends the note immediately and swaps in the saved copy', async () => {
    const incident = await findIncident('investigating');
    slowDown('post', '/api/incidents/:incidentId/notes');
    const { result } = await renderIncident(incident.id);
    const lastNote = () => result.current.detail.data?.notes.at(-1);

    act(() => result.current.addNote.mutate({ message: '  Rolled back the deploy.  ' }));

    await waitFor(() => expect(lastNote()?.message).toBe('Rolled back the deploy.'));
    const pending = lastNote();
    expect(pending && isOptimisticNote(pending)).toBe(true);

    await waitFor(() => expect(result.current.addNote.isSuccess).toBe(true));
    const notes = result.current.detail.data?.notes ?? [];
    expect(notes.filter((note) => note.message === 'Rolled back the deploy.')).toHaveLength(1);
    expect(notes.some(isOptimisticNote)).toBe(false);
  });

  it('removes the note on failure and keeps the text for another try', async () => {
    const incident = await findIncident('investigating');
    server.use(
      http.post('/api/incidents/:incidentId/notes', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'Server error' }, { status: 500 }),
      ),
    );
    const { result } = await renderIncident(incident.id);
    const noteCount = result.current.detail.data?.notes.length;

    act(() => result.current.addNote.mutate({ message: 'Paging the database team.' }));

    await waitFor(() => expect(result.current.addNote.isError).toBe(true));
    expect(result.current.detail.data?.notes).toHaveLength(noteCount ?? 0);
    expect(result.current.addNote.variables).toEqual({ message: 'Paging the database team.' });
  });
});

describe('useCreateIncident', () => {
  const input = createIncidentRequestSchema.parse({
    title: 'Payment webhooks are retrying',
    description: 'Webhook deliveries to the payment provider are failing and piling up retries.',
    status: 'triggered',
    severity: 'high',
    service: 'payments-api',
    assigneeId: null,
  });

  it('retries a lost response without creating a duplicate', async () => {
    let attempts = 0;
    server.use(
      http.post('/api/incidents', async ({ request }) => {
        attempts += 1;
        if (attempts > 1) return;
        // The server saves the incident, but the response never reaches the client.
        const body = createIncidentRequestSchema.parse(await request.clone().json());
        db.createIncident(body, CURRENT_USER, request.headers.get('idempotency-key') ?? undefined);
        return HttpResponse.error();
      }),
    );
    const { wrapper, queryClient } = createQueryWrapper();
    const { result } = renderHook(() => useCreateIncident(), { wrapper });

    act(() => result.current.mutate({ input, idempotencyKey: 'create-attempt-1' }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(attempts).toBe(2);
    expect((await fetchIncidents(DEFAULT_LIST_QUERY)).total).toBe(DEFAULT_INCIDENT_COUNT + 1);

    const created = result.current.data;
    expect(created?.title).toBe(input.title);
    expect(queryClient.getQueryData(incidentKeys.detail(created?.id ?? ''))).toEqual(created);
  });
});
