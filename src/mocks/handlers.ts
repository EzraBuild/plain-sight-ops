/**
 * MSW request handlers implementing the contract in docs/API.md.
 *
 * Every handler follows the same steps: simulate the network (latency,
 * forced or random failures), validate input with the shared Zod schemas,
 * delegate to the db, then map the DbResult to an HTTP response.
 */
import { delay, http, HttpResponse, sse, type JsonBodyType } from 'msw';
import type { z } from 'zod';
import { listIncidentsParamsSchema } from '@/api/list-query';
import {
  addNoteRequestSchema,
  assignIncidentRequestSchema,
  createIncidentRequestSchema,
  updateStatusRequestSchema,
  type ApiErrorBody,
  type IncidentEvent,
  type IncidentEventType,
} from '@/api/schemas';
import { can, canAssignTo, canChangeStatusFrom } from '@/domain/permissions';
import { CURRENT_USER, TEAM_USERS } from './data/catalog';
import * as db from './db';
import { subscribeToEvents } from './events';
import { runtimeRandom } from './random';
import {
  getMockSettings,
  readOverrides,
  rollConflict,
  rollFailure,
  sampleLatency,
  type ForcedFailure,
  type RequestOverrides,
} from './settings';
import { retainSimulator } from './simulator';

const API = '/api';

/** How long a forced `timeout` hangs before the gateway gives up. */
const GATEWAY_TIMEOUT_MS = 30_000;
const SSE_RETRY_MS = 5_000;

type IncidentParams = { incidentId: string };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const FAILURE_RESPONSES: Record<Exclude<ForcedFailure, 'timeout' | 'network'>, ApiErrorBody> = {
  '400': { code: 'VALIDATION_ERROR', message: 'The request is invalid.' },
  '404': { code: 'NOT_FOUND', message: 'The requested resource does not exist.' },
  '409': { code: 'INCIDENT_VERSION_CONFLICT', message: 'The incident was changed by another user.' },
  '500': { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' },
  '503': { code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable.' },
};

function respond<T extends JsonBodyType>(result: db.DbResult<T>, successStatus = 200) {
  return result.ok
    ? HttpResponse.json(result.value, { status: successStatus })
    : HttpResponse.json(result.body, { status: result.status });
}

/**
 * Applies latency and failure injection. Resolves to a Response when the
 * request should fail, otherwise to the overrides for the handler to use.
 */
async function simulateNetwork(request: Request): Promise<Response | RequestOverrides> {
  // No connection, simulated from the Mock API panel or real (the browser says it's offline).
  if (getMockSettings().offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return HttpResponse.error();
  }
  const overrides = readOverrides(request.headers);
  await delay(overrides.delay ?? sampleLatency());

  switch (overrides.failure) {
    case undefined:
      break;
    case 'network':
      return HttpResponse.error();
    case 'timeout':
      await delay(GATEWAY_TIMEOUT_MS);
      return HttpResponse.json<ApiErrorBody>(
        { code: 'GATEWAY_TIMEOUT', message: 'The server took too long to respond.' },
        { status: 504 },
      );
    default:
      return HttpResponse.json(FAILURE_RESPONSES[overrides.failure], { status: Number(overrides.failure) });
  }

  if (rollFailure()) return HttpResponse.json(FAILURE_RESPONSES['500'], { status: 500 });
  return overrides;
}

/** Forced via header, or rolled at random (versioned writes only). */
function maybeSimulateConcurrentEdit(incidentId: string, overrides: RequestOverrides, version?: number): void {
  if (overrides.conflict || (version !== undefined && rollConflict())) {
    db.simulateConcurrentEdit(incidentId, runtimeRandom.pick(TEAM_USERS));
  }
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join('.') : 'body';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

const invalid = (error: z.ZodError, message?: string) => respond(db.validationError(fieldErrorsOf(error), message));

/** The signed-in user's role. A real server would read it from the session; the mock reads its settings. */
const currentRole = () => getMockSettings().role;

const forbidden = () =>
  HttpResponse.json<ApiErrorBody>(
    { code: 'FORBIDDEN', message: 'Your role does not allow this action.' },
    { status: 403 },
  );

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export const handlers = [
  http.get(`${API}/me`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;
    return HttpResponse.json({ user: CURRENT_USER, role: currentRole() });
  }),

  http.get(`${API}/incidents`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;

    const params = Object.fromEntries(new URL(request.url).searchParams);
    const query = listIncidentsParamsSchema.safeParse(params);
    if (!query.success) return invalid(query.error, 'The list query is invalid.');
    return HttpResponse.json(db.listIncidents(query.data));
  }),

  // Before /incidents/:incidentId, so "stats" is never read as an incident id.
  http.get(`${API}/incidents/stats`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;
    return HttpResponse.json(db.getIncidentStats());
  }),

  http.get<IncidentParams>(`${API}/incidents/:incidentId`, async ({ request, params }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;
    return respond(db.getIncident(params.incidentId));
  }),

  http.post(`${API}/incidents`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;

    if (!can(currentRole(), 'createIncident')) return forbidden();
    const body = createIncidentRequestSchema.safeParse(await readJson(request));
    if (!body.success) return invalid(body.error);

    const idempotencyKey = request.headers.get('idempotency-key')?.slice(0, 255) || undefined;
    return respond(db.createIncident(body.data, CURRENT_USER, idempotencyKey), 201);
  }),

  http.patch<IncidentParams>(`${API}/incidents/:incidentId/status`, async ({ request, params }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;

    const body = updateStatusRequestSchema.safeParse(await readJson(request));
    if (!body.success) return invalid(body.error, 'The status update is invalid.');
    const current = db.getIncident(params.incidentId);
    if (current.ok && !canChangeStatusFrom(currentRole(), current.value.status)) return forbidden();

    maybeSimulateConcurrentEdit(params.incidentId, network, body.data.version);
    return respond(db.updateIncidentStatus(params.incidentId, body.data, CURRENT_USER));
  }),

  http.patch<IncidentParams>(`${API}/incidents/:incidentId/assignee`, async ({ request, params }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;

    const body = assignIncidentRequestSchema.safeParse(await readJson(request));
    if (!body.success) return invalid(body.error, 'The assignment is invalid.');
    if (!canAssignTo(currentRole(), body.data.assigneeId, CURRENT_USER.id)) return forbidden();

    maybeSimulateConcurrentEdit(params.incidentId, network, body.data.version);
    return respond(db.assignIncident(params.incidentId, body.data, CURRENT_USER));
  }),

  http.post<IncidentParams>(`${API}/incidents/:incidentId/notes`, async ({ request, params }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;

    if (!can(currentRole(), 'addNote')) return forbidden();
    const body = addNoteRequestSchema.safeParse(await readJson(request));
    if (!body.success) return invalid(body.error, 'The note is invalid.');
    return respond(db.addNote(params.incidentId, body.data.message, CURRENT_USER), 201);
  }),

  http.get(`${API}/users`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;
    return HttpResponse.json({ items: db.listUsers() });
  }),

  http.get(`${API}/services`, async ({ request }) => {
    const network = await simulateNetwork(request);
    if (network instanceof Response) return network;
    return HttpResponse.json({ items: db.listServices() });
  }),

  // Unknown API routes get a JSON 404 instead of falling through to the
  // static host (which would answer with index.html).
  http.all(`${API}/*`, () => HttpResponse.json(FAILURE_RESPONSES['404'], { status: 404 })),
];

/**
 * GET /api/incidents/events (SSE). Built on demand because msw's `sse()`
 * requires `EventSource`, which jsdom lacks; the browser registers these
 * ahead of `handlers` so "events" is never read as an incident id.
 */
export function createRealtimeHandlers() {
  return [
    sse<Record<IncidentEventType, IncidentEvent>>(`${API}/incidents/events`, ({ client, request }) => {
      client.send({ retry: SSE_RETRY_MS });
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        release();
        window.removeEventListener('offline', close);
      };
      const unsubscribe = subscribeToEvents((event) => client.send({ event: event.type, data: event }));
      const release = retainSimulator();
      request.signal.addEventListener('abort', close, { once: true });
      // A dropped connection ends the stream, as it would on a real network. Waiting for the
      // browser to cancel isn't enough: MSW 2.15 doesn't mark a cancelled stream as closed, so
      // later events would be written to it and logged as errors.
      window.addEventListener('offline', close);
    }),
  ];
}
