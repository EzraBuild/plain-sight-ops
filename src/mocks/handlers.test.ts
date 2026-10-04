/**
 * Contract tests for the mock API: real `fetch` calls through MSW, asserting
 * the behavior documented in docs/API.md.
 */
import { describe, expect, it } from 'vitest';
import {
  apiErrorBodySchema,
  incidentEventSchema,
  incidentListResponseSchema,
  incidentSchema,
  incidentStatsSchema,
  serviceListResponseSchema,
  sessionSchema,
  updateStatusResponseSchema,
  userListResponseSchema,
  type Incident,
  type IncidentEvent,
} from '@/api/schemas';
import { canTransition, SEVERITY_WEIGHT } from '@/domain/incident';
import { CURRENT_USER } from '@/lib/session';
import { TEST_NOW, TEST_SEED } from '@/test/constants';
import { subscribeToEvents } from './events';
import { DEFAULT_INCIDENT_COUNT, generateSeed } from './seed';
import { configureMock } from './settings';

function api(path: string, init: RequestInit & { json?: unknown } = {}) {
  const { json, headers, ...rest } = init;
  return fetch(`${window.location.origin}/api${path}`, {
    ...rest,
    headers: { ...(json !== undefined && { 'Content-Type': 'application/json' }), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
}

async function list(query = '') {
  const response = await api(`/incidents${query}`);
  expect(response.status).toBe(200);
  return incidentListResponseSchema.parse(await response.json());
}

async function firstWithStatus(status: Incident['status']): Promise<Incident> {
  const [incident] = (await list(`?status=${status}&pageSize=1`)).items;
  if (!incident) throw new Error(`No ${status} incident in the seed`);
  return incident;
}

async function errorBody(response: Response) {
  return apiErrorBodySchema.parse(await response.json());
}

describe('seed data', () => {
  it('is deterministic and large enough for performance testing', () => {
    const a = generateSeed({ seed: TEST_SEED, now: TEST_NOW });
    const b = generateSeed({ seed: TEST_SEED, now: TEST_NOW });

    expect(a).toEqual(b);
    expect(a.incidents.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(a.incidents.map((i) => i.id)).size).toBe(a.incidents.length);
  });

  it('produces internally consistent incidents', () => {
    for (const incident of generateSeed({ seed: TEST_SEED, now: TEST_NOW }).incidents) {
      expect(() => incidentSchema.parse(incident)).not.toThrow();
      expect(incident.updatedAt >= incident.createdAt).toBe(true);
      expect(Date.parse(incident.updatedAt)).toBeLessThanOrEqual(TEST_NOW);
      expect(incident.version).toBe(incident.activity.length);
      const noteTimes = incident.notes.map((n) => n.createdAt);
      expect(noteTimes).toEqual([...noteTimes].sort());
    }
  });
});

describe('GET /api/incidents', () => {
  it('filters by when incidents were created, including the start and excluding the end', async () => {
    const { items: [newest] } = await list('?sort=createdAt&order=desc&pageSize=1');
    if (!newest) throw new Error('No incidents in the seed');
    const createdTo = new Date(Date.parse(newest.createdAt) + 1).toISOString();
    const createdFrom = new Date(Date.parse(newest.createdAt) - 6 * 60 * 60 * 1000).toISOString();

    const page = await list(`?createdFrom=${createdFrom}&createdTo=${createdTo}&pageSize=100`);
    expect(page.total).toBeGreaterThan(0);
    for (const incident of page.items) {
      expect(incident.createdAt >= createdFrom && incident.createdAt < createdTo).toBe(true);
    }
    expect(page.items.map((incident) => incident.id)).toContain(newest.id);

    const excluded = await list(`?createdFrom=${createdFrom}&createdTo=${newest.createdAt}&pageSize=100`);
    expect(excluded.items.map((incident) => incident.id)).not.toContain(newest.id);
  });

  it('rejects a created range that is not a date and time', async () => {
    const response = await api('/incidents?createdFrom=yesterday');
    expect(response.status).toBe(400);
    expect((await errorBody(response)).code).toBe('VALIDATION_ERROR');
  });

  it('returns the first page sorted by most recently updated', async () => {
    const body = await list();

    expect(body).toMatchObject({ page: 1, pageSize: 25, total: DEFAULT_INCIDENT_COUNT, totalPages: 48 });
    expect(body.items).toHaveLength(25);
    const updated = body.items.map((i) => i.updatedAt);
    expect(updated).toEqual([...updated].sort().reverse());
  });

  it('pages through every record exactly once, even with heavy sort ties', async () => {
    const seen: string[] = [];
    for (let page = 1; page <= 12; page++) {
      const body = await list(`?sort=severity&order=desc&pageSize=100&page=${page}`);
      seen.push(...body.items.map((i) => i.id));
    }
    expect(seen).toHaveLength(DEFAULT_INCIDENT_COUNT);
    expect(new Set(seen).size).toBe(DEFAULT_INCIDENT_COUNT);
  });

  it('sorts by severity, most severe first for desc', async () => {
    const { items } = await list('?sort=severity&order=desc&pageSize=100');
    const weights = items.map((i) => SEVERITY_WEIGHT[i.severity]);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
    expect(items[0]?.severity).toBe('critical');
  });

  it('combines status, severity and service filters', async () => {
    const { items, total } = await list(
      '?status=triggered,investigating&severity=critical,high&service=payments-api,orders-api&pageSize=100',
    );
    expect(total).toBeGreaterThan(0);
    for (const incident of items) {
      expect(['triggered', 'investigating']).toContain(incident.status);
      expect(['critical', 'high']).toContain(incident.severity);
      expect(['payments-api', 'orders-api']).toContain(incident.service);
    }
  });

  it('searches by id, title, service and assignee name', async () => {
    expect((await list('?q=INC-1042')).items.map((i) => i.id)).toContain('INC-1042');
    expect((await list('?q=checkout-web&pageSize=100')).items.every((i) => i.service === 'checkout-web')).toBe(true);

    const byTitle = await list('?q=readiness%20probes&pageSize=100');
    expect(byTitle.total).toBeGreaterThan(0);
    expect(byTitle.items.every((i) => i.title.toLowerCase().includes('readiness probes'))).toBe(true);

    const byAssignee = await list('?q=maya&pageSize=100');
    expect(byAssignee.total).toBeGreaterThan(0);
    expect(byAssignee.items.every((i) => i.assignee?.name === 'Maya Chen')).toBe(true);
  });

  it('matches names regardless of accents', async () => {
    const { items, total } = await list('?q=tomas&pageSize=100');
    expect(total).toBeGreaterThan(0);
    expect(items.every((i) => i.assignee?.name === 'Tomás Ferreira')).toBe(true);
  });

  it('returns an empty page past the end instead of failing', async () => {
    const body = await list('?page=999');
    expect(body.items).toEqual([]);
    expect(body.total).toBe(DEFAULT_INCIDENT_COUNT);
  });

  it('rejects invalid query values with field errors', async () => {
    const response = await api('/incidents?status=exploded&pageSize=5000');
    expect(response.status).toBe(400);
    const body = await errorBody(response);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.fieldErrors ?? {})).toEqual(expect.arrayContaining(['status.0', 'pageSize']));
  });
});

describe('GET /api/incidents/stats', () => {
  const sum = (counts: Record<string, number>) => Object.values(counts).reduce((total, count) => total + count, 0);

  it('agrees with what the list endpoint reports', async () => {
    const response = await api('/incidents/stats');
    expect(response.status).toBe(200);
    const stats = incidentStatsSchema.parse(await response.json());

    const { total } = await list('?pageSize=1');
    const open = (await list('?status=triggered,acknowledged,investigating&pageSize=1')).total;
    const triggered = (await list('?status=triggered&pageSize=1')).total;

    expect(sum(stats.byStatus)).toBe(total);
    expect(stats.byStatus.triggered).toBe(triggered);
    expect(stats.open.total).toBe(open);
    expect(sum(stats.open.bySeverity)).toBe(open);
    expect(stats.open.unassigned).toBeLessThanOrEqual(open);
  });

  it('measures time windows on the seed timeline, so they are the same on every run', async () => {
    const stats = incidentStatsSchema.parse(await (await api('/incidents/stats')).json());

    expect(Math.abs(Date.parse(stats.generatedAt) - TEST_NOW)).toBeLessThan(60_000);
    const { start, counts } = stats.createdPerHour;
    const hour = 60 * 60 * 1000;
    expect(counts).toHaveLength(7 * 24);
    expect(counts.reduce((total, count) => total + count, 0)).toBeGreaterThan(0);
    // Buckets start on a whole hour, and the last one is the current hour.
    expect(Date.parse(start) % hour).toBe(0);
    expect(Date.parse(stats.generatedAt) - Date.parse(start)).toBeGreaterThanOrEqual(167 * hour);
    expect(Date.parse(stats.generatedAt) - Date.parse(start)).toBeLessThan(168 * hour);
    expect(stats.meanTimeToAcknowledgeMs).toEqual(expect.any(Number));
    expect(stats.meanTimeToResolveMs).toEqual(expect.any(Number));
  });
});

describe('GET /api/incidents/:id', () => {
  it('returns the full incident including notes', async () => {
    const response = await api('/incidents/INC-1042');
    expect(response.status).toBe(200);
    const incident = incidentSchema.parse(await response.json());
    expect(incident.id).toBe('INC-1042');
  });

  it('returns the documented 404 body', async () => {
    const response = await api('/incidents/INC-0');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: 'INCIDENT_NOT_FOUND',
      message: 'The requested incident does not exist.',
    });
  });
});

describe('POST /api/incidents', () => {
  const valid = {
    title: 'Checkout latency increased',
    description: 'The 95th percentile latency has exceeded the alert threshold.',
    status: 'triggered',
    severity: 'high',
    service: 'checkout-web',
    assigneeId: 'usr-18',
  };

  it('creates an incident that is immediately listable', async () => {
    const response = await api('/incidents', { method: 'POST', json: valid });
    expect(response.status).toBe(201);
    const created = incidentSchema.parse(await response.json());
    expect(created).toMatchObject({ id: 'INC-2201', version: 2, assignee: { name: 'Omar Hassan' } });

    const { items } = await list();
    expect(items[0]?.id).toBe(created.id);
  });

  it('returns field errors for invalid input', async () => {
    const response = await api('/incidents', {
      method: 'POST',
      json: { ...valid, title: 'Bad', description: '   ', severity: 'urgent' },
    });
    expect(response.status).toBe(400);
    const body = await errorBody(response);
    expect(body.fieldErrors).toMatchObject({
      title: ['Title must contain at least 5 characters.'],
      description: [expect.stringContaining('at least 20 characters')],
      severity: ['Select a severity.'],
    });
  });

  it('rejects services and assignees that do not exist', async () => {
    const response = await api('/incidents', {
      method: 'POST',
      json: { ...valid, service: 'mainframe', assigneeId: 'usr-999' },
    });
    expect(response.status).toBe(400);
    expect((await errorBody(response)).fieldErrors).toMatchObject({
      service: [expect.any(String)],
      assigneeId: [expect.any(String)],
    });
  });

  it('replays the original result for a repeated Idempotency-Key', async () => {
    const send = () =>
      api('/incidents', { method: 'POST', json: valid, headers: { 'Idempotency-Key': 'create-abc' } });
    const first = incidentSchema.parse(await (await send()).json());
    const second = incidentSchema.parse(await (await send()).json());

    expect(second.id).toBe(first.id);
    expect((await list()).total).toBe(DEFAULT_INCIDENT_COUNT + 1);
  });
});

describe('PATCH /api/incidents/:id/status', () => {
  it('applies an allowed transition, bumps the version and records activity', async () => {
    const incident = await firstWithStatus('triggered');
    const response = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      json: { status: 'acknowledged', version: incident.version },
    });

    expect(response.status).toBe(200);
    const body = updateStatusResponseSchema.parse(await response.json());
    expect(body).toMatchObject({ id: incident.id, status: 'acknowledged', version: incident.version + 1 });

    const reloaded = incidentSchema.parse(await (await api(`/incidents/${incident.id}`)).json());
    expect(reloaded.activity.at(-1)).toMatchObject({ type: 'status_changed', from: 'triggered', to: 'acknowledged' });
  });

  it('rejects a stale version with 409 and the current version', async () => {
    const incident = await firstWithStatus('triggered');
    const response = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      json: { status: 'acknowledged', version: incident.version - 1 },
    });

    expect(response.status).toBe(409);
    expect(await errorBody(response)).toEqual({
      code: 'INCIDENT_VERSION_CONFLICT',
      message: 'The incident was changed by another user.',
      currentVersion: incident.version,
    });
  });

  it('turns X-Mock-Conflict into a genuine concurrent edit', async () => {
    const incident = await firstWithStatus('triggered');
    const response = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      json: { status: 'acknowledged', version: incident.version },
      headers: { 'X-Mock-Conflict': 'true' },
    });

    expect(response.status).toBe(409);
    expect((await errorBody(response)).currentVersion).toBe(incident.version + 1);
  });

  it('rejects transitions the workflow does not allow', async () => {
    const incident = await firstWithStatus('investigating');
    expect(canTransition('investigating', 'triggered')).toBe(false);

    const response = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      json: { status: 'triggered', version: incident.version },
    });
    expect(response.status).toBe(400);
    expect((await errorBody(response)).code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('supports re-opening a resolved incident', async () => {
    const incident = await firstWithStatus('resolved');
    const response = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      json: { status: 'investigating', version: incident.version },
    });
    expect(response.status).toBe(200);
  });

  it('publishes an incident.updated event', async () => {
    const events: IncidentEvent[] = [];
    const unsubscribe = subscribeToEvents((event) => events.push(incidentEventSchema.parse(event)));
    const incident = await firstWithStatus('triggered');

    await api(`/incidents/${incident.id}/status`, { method: 'PATCH', json: { status: 'acknowledged' } });
    unsubscribe();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'incident.updated', incident: { id: incident.id } });
  });
});

describe('PATCH /api/incidents/:id/assignee', () => {
  it('assigns, reassigns and unassigns', async () => {
    const incident = await firstWithStatus('investigating');
    const assign = async (assigneeId: string | null) => {
      const response = await api(`/incidents/${incident.id}/assignee`, { method: 'PATCH', json: { assigneeId } });
      expect(response.status).toBe(200);
      return incidentSchema.parse(await response.json());
    };

    expect((await assign('usr-12')).assignee?.name).toBe('Maya Chen');
    expect((await assign('usr-18')).assignee?.name).toBe('Omar Hassan');
    expect((await assign(null)).assignee).toBeNull();
  });

  it('rejects unknown users', async () => {
    const response = await api('/incidents/INC-1042/assignee', { method: 'PATCH', json: { assigneeId: 'usr-999' } });
    expect(response.status).toBe(400);
    expect((await errorBody(response)).fieldErrors).toHaveProperty('assigneeId');
  });
});

describe('POST /api/incidents/:id/notes', () => {
  it('rejects empty and whitespace-only notes', async () => {
    for (const message of ['', '   \n\t ']) {
      const response = await api('/incidents/INC-1042/notes', { method: 'POST', json: { message } });
      expect(response.status).toBe(400);
      expect((await errorBody(response)).fieldErrors).toEqual({ message: ['Note cannot be empty.'] });
    }
  });

  it('appends a trimmed note last without bumping the version', async () => {
    const before = incidentSchema.parse(await (await api('/incidents/INC-1042')).json());
    const response = await api('/incidents/INC-1042/notes', {
      method: 'POST',
      json: { message: '  Restarted the worker pool.  ' },
    });
    expect(response.status).toBe(201);

    const after = incidentSchema.parse(await (await api('/incidents/INC-1042')).json());
    expect(after.notes.at(-1)).toMatchObject({ message: 'Restarted the worker pool.', author: { id: 'usr-current' } });
    expect(after.version).toBe(before.version);
  });
});

describe('reference data', () => {
  it('lists users and services', async () => {
    const users = userListResponseSchema.parse(await (await api('/users')).json());
    const services = serviceListResponseSchema.parse(await (await api('/services')).json());
    expect(users.items).toEqual(expect.arrayContaining([{ id: 'usr-12', name: 'Maya Chen', email: 'maya@example.com' }]));
    expect(services.items).toEqual(expect.arrayContaining(['payments-api', 'checkout-web', 'identity-service']));
  });
});

describe('roles', () => {
  const patch = (id: string, field: 'status' | 'assignee', json: unknown) =>
    api(`/incidents/${id}/${field}`, { method: 'PATCH', json });

  async function expectForbidden(response: Response) {
    expect(response.status).toBe(403);
    expect((await errorBody(response)).code).toBe('FORBIDDEN');
  }

  it('reports who is signed in and with which role', async () => {
    configureMock({ role: 'responder' });
    const session = sessionSchema.parse(await (await api('/me')).json());
    expect(session).toEqual({ user: CURRENT_USER, role: 'responder' });
  });

  it('refuses every change from a viewer and leaves the incident alone', async () => {
    configureMock({ role: 'viewer' });
    const incident = await firstWithStatus('triggered');

    await expectForbidden(await patch(incident.id, 'status', { status: 'acknowledged' }));
    await expectForbidden(await patch(incident.id, 'assignee', { assigneeId: CURRENT_USER.id }));
    await expectForbidden(await api(`/incidents/${incident.id}/notes`, { method: 'POST', json: { message: 'Looking.' } }));
    await expectForbidden(
      await api('/incidents', {
        method: 'POST',
        json: {
          title: 'Checkout latency increased',
          description: 'The 95th percentile latency has exceeded the alert threshold.',
          status: 'triggered',
          severity: 'high',
          service: 'checkout-web',
        },
      }),
    );

    const after = incidentSchema.parse(await (await api(`/incidents/${incident.id}`)).json());
    expect(after).toEqual(incident);
  });

  it('lets a responder work and take incidents, but not reopen, reassign or unassign them', async () => {
    configureMock({ role: 'responder' });
    const triggered = await firstWithStatus('triggered');
    const resolved = await firstWithStatus('resolved');

    expect((await patch(triggered.id, 'status', { status: 'acknowledged' })).status).toBe(200);
    expect((await patch(triggered.id, 'assignee', { assigneeId: CURRENT_USER.id })).status).toBe(200);
    await expectForbidden(await patch(triggered.id, 'assignee', { assigneeId: 'usr-12' }));
    await expectForbidden(await patch(triggered.id, 'assignee', { assigneeId: null }));
    await expectForbidden(await patch(resolved.id, 'status', { status: 'investigating' }));
  });
});

describe('failure injection', () => {
  it('fails every request like a dropped network while offline', async () => {
    configureMock({ offline: true });
    await expect(api('/incidents')).rejects.toThrow();
    configureMock({ offline: false });
    expect((await api('/incidents')).status).toBe(200);
  });

  it.each(['400', '404', '409', '500', '503'])('X-Mock-Failure: %s returns that status with a safe body', async (code) => {
    const response = await api('/incidents', { headers: { 'X-Mock-Failure': code } });
    expect(response.status).toBe(Number(code));
    const body = await errorBody(response);
    expect(body.message).not.toMatch(/stack|Error:|at \w+ \(/);
  });

  it('X-Mock-Failure: network makes fetch reject', async () => {
    await expect(api('/incidents', { headers: { 'X-Mock-Failure': 'network' } })).rejects.toThrow(TypeError);
  });

  it('random failures follow the configured failure rate', async () => {
    configureMock({ failureRate: 1 });
    expect((await api('/incidents')).status).toBe(500);
  });

  it('answers unknown API routes with JSON 404', async () => {
    const response = await api('/nope');
    expect(response.status).toBe(404);
    expect((await errorBody(response)).code).toBe('NOT_FOUND');
  });
});
