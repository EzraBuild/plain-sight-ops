/**
 * In-memory incident store behind the mock API.
 *
 * Handlers own HTTP concerns (parsing, latency, chaos); this module owns
 * business rules (filtering, versioning, transitions) and returns
 * `DbResult`s that map one-to-one onto HTTP responses.
 */
import type { IncidentListQuery } from '@/api/list-query';
import type {
  ApiErrorBody,
  CreateIncidentRequest,
  Incident,
  IncidentActivity,
  IncidentListResponse,
  IncidentNote,
  IncidentStats,
  UpdateStatusResponse,
  UserSummary,
} from '@/api/schemas';
import {
  canTransition,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  SEVERITY_WEIGHT,
  type IncidentStatus,
} from '@/domain/incident';
import { publishEvent } from './events';
import { generateSeed, type SeedData, type SeedOptions } from './seed';

type Failure = { ok: false; status: 400 | 404 | 409; body: ApiErrorBody };
export type DbResult<T> = { ok: true; value: T } | Failure;

interface Store {
  incidents: Map<string, Incident>;
  users: Map<string, UserSummary>;
  services: readonly string[];
  counters: SeedData['counters'];
  /** Maps an Idempotency-Key to the id of the incident it created. */
  idempotencyKeys: Map<string, string>;
  /** The seed's "now" and the wall-clock time it was taken, so stats follow the seed's timeline. */
  clock: { seedNow: number; startedAt: number };
}

let store: Store | undefined;

function createStore(seed: SeedData, seedNow: number): Store {
  return {
    clock: { seedNow, startedAt: Date.now() },
    incidents: new Map(seed.incidents.map((incident) => [incident.id, incident])),
    users: new Map(seed.users.map((user) => [user.id, user])),
    services: seed.services,
    counters: { ...seed.counters },
    idempotencyKeys: new Map(),
  };
}

/** Lazily seeded so importing the module stays cheap. */
function db(): Store {
  if (!store) {
    const now = Date.now();
    store = createStore(generateSeed({ now }), now);
  }
  return store;
}

export function resetDb(options: SeedOptions = {}): void {
  const now = options.now ?? Date.now();
  store = createStore(generateSeed({ ...options, now }), now);
}

/**
 * "Now" on the seed's timeline: the real time in the browser, and the fixed
 * test date in tests, so time-window stats are deterministic there.
 */
function currentTime(): number {
  const { seedNow, startedAt } = db().clock;
  return seedNow + (Date.now() - startedAt);
}

// Callers get copies, so nothing outside this module can mutate stored rows.
const clone = <T>(value: T): T => structuredClone(value);
const ok = <T>(value: T): DbResult<T> => ({ ok: true, value });

const notFound = (): Failure => ({
  ok: false,
  status: 404,
  body: { code: 'INCIDENT_NOT_FOUND', message: 'The requested incident does not exist.' },
});

const versionConflict = (incident: Incident): Failure => ({
  ok: false,
  status: 409,
  body: {
    code: 'INCIDENT_VERSION_CONFLICT',
    message: 'The incident was changed by another user.',
    currentVersion: incident.version,
  },
});

export const validationError = (
  fieldErrors: Record<string, string[]>,
  message = 'The submitted incident is invalid.',
): Failure => ({ ok: false, status: 400, body: { code: 'VALIDATION_ERROR', message, fieldErrors } });

/** Records a change: bumps `updatedAt` (monotonically) and returns the timestamp. */
function touch(incident: Incident, { bumpVersion }: { bumpVersion: boolean }): string {
  const at = new Date(Math.max(Date.now(), Date.parse(incident.updatedAt) + 1)).toISOString();
  incident.updatedAt = at;
  if (bumpVersion) incident.version += 1;
  return at;
}

function nextActivityId(): string {
  return `act-${db().counters.activity++}`;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** Case- and accent-insensitive ("tomas" finds "Tomás"). */
const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const compareStrings = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const incidentNumber = (incident: Incident) => Number(incident.id.replace(/\D/g, ''));

function compareIncidents(a: Incident, b: Incident, sort: IncidentListQuery['sort']): number {
  switch (sort) {
    case 'severity':
      return SEVERITY_WEIGHT[a.severity] - SEVERITY_WEIGHT[b.severity];
    case 'createdAt':
      return compareStrings(a.createdAt, b.createdAt);
    case 'updatedAt':
      return compareStrings(a.updatedAt, b.updatedAt);
  }
}

export function listIncidents(query: IncidentListQuery): IncidentListResponse {
  // Every term must match somewhere: "payments latency" narrows, not widens.
  const terms = fold(query.q).split(/\s+/).filter(Boolean);
  const statuses = new Set(query.status);
  const severities = new Set(query.severity);
  const services = new Set(query.service);
  const createdFrom = query.createdFrom ? Date.parse(query.createdFrom) : -Infinity;
  const createdTo = query.createdTo ? Date.parse(query.createdTo) : Infinity;
  const direction = query.order === 'asc' ? 1 : -1;

  const matches = [...db().incidents.values()].filter((incident) => {
    if (statuses.size && !statuses.has(incident.status)) return false;
    if (severities.size && !severities.has(incident.severity)) return false;
    if (services.size && !services.has(incident.service)) return false;
    const created = Date.parse(incident.createdAt);
    if (created < createdFrom || created >= createdTo) return false;
    if (!terms.length) return true;
    const haystack = fold(`${incident.id} ${incident.title} ${incident.service} ${incident.assignee?.name ?? ''}`);
    return terms.every((term) => haystack.includes(term));
  });

  // Deterministic tie-breakers (newest update, then highest id) keep page
  // boundaries stable, so paging never shows a record twice or skips one.
  matches.sort(
    (a, b) =>
      compareIncidents(a, b, query.sort) * direction ||
      compareStrings(b.updatedAt, a.updatedAt) ||
      incidentNumber(b) - incidentNumber(a),
  );

  const start = (query.page - 1) * query.pageSize;
  return {
    items: matches.slice(start, start + query.pageSize).map(clone),
    page: query.page,
    pageSize: query.pageSize,
    total: matches.length,
    totalPages: Math.ceil(matches.length / query.pageSize),
  };
}

const HOUR_MS = 60 * 60 * 1000;
const RESPONSE_WINDOW_MS = 7 * 24 * HOUR_MS;
/** Hourly counts cover the last 7 days, the current hour included. */
const HOURS_COUNTED = 7 * 24;

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/** How long after creation an incident first reached a step, if it did. */
function timeTo(incident: Incident, reached: (from: IncidentStatus, to: IncidentStatus) => boolean): number | undefined {
  const step = incident.activity.find((entry) => entry.type === 'status_changed' && reached(entry.from, entry.to));
  return step && Date.parse(step.createdAt) - Date.parse(incident.createdAt);
}

export function getIncidentStats(): IncidentStats {
  const now = currentTime();
  const incidents = [...db().incidents.values()];
  const open = incidents.filter((incident) => incident.status !== 'resolved');
  const countBy = <K extends string>(keys: readonly K[], items: Incident[], key: (incident: Incident) => K) =>
    Object.fromEntries(keys.map((k) => [k, items.filter((incident) => key(incident) === k).length])) as Record<K, number>;

  const recent = incidents.filter((incident) => now - Date.parse(incident.createdAt) <= RESPONSE_WINDOW_MS);
  const defined = (values: (number | undefined)[]) => values.filter((value) => value !== undefined);

  // Buckets start on whole hours, so the client can place them on its own clock.
  const windowStart = Math.floor(now / HOUR_MS) * HOUR_MS - (HOURS_COUNTED - 1) * HOUR_MS;
  const counts = Array.from({ length: HOURS_COUNTED }, () => 0);
  for (const incident of incidents) {
    const created = Date.parse(incident.createdAt);
    const slot = Math.floor((created - windowStart) / HOUR_MS);
    if (created <= now && slot >= 0 && slot < HOURS_COUNTED) counts[slot] = (counts[slot] ?? 0) + 1;
  }

  return {
    generatedAt: new Date(now).toISOString(),
    open: {
      total: open.length,
      unassigned: open.filter((incident) => incident.assignee === null).length,
      bySeverity: countBy(INCIDENT_SEVERITIES, open, (incident) => incident.severity),
    },
    byStatus: countBy(INCIDENT_STATUSES, incidents, (incident) => incident.status),
    meanTimeToAcknowledgeMs: mean(defined(recent.map((incident) => timeTo(incident, (from) => from === 'triggered')))),
    meanTimeToResolveMs: mean(defined(recent.map((incident) => timeTo(incident, (_from, to) => to === 'resolved')))),
    createdPerHour: { start: new Date(windowStart).toISOString(), counts },
  };
}

export function getIncident(id: string): DbResult<Incident> {
  const incident = db().incidents.get(id);
  return incident ? ok(clone(incident)) : notFound();
}

export function listUsers(): UserSummary[] {
  return [...db().users.values()].map(clone).sort((a, b) => a.name.localeCompare(b.name));
}

export function listServices(): string[] {
  return [...db().services].sort();
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export function createIncident(
  input: CreateIncidentRequest,
  actor: UserSummary,
  idempotencyKey?: string,
): DbResult<Incident> {
  const s = db();

  if (idempotencyKey) {
    const existing = s.incidents.get(s.idempotencyKeys.get(idempotencyKey) ?? '');
    if (existing) return ok(clone(existing));
  }

  const fieldErrors: Record<string, string[]> = {};
  if (!s.services.includes(input.service)) fieldErrors.service = ['Select a known service.'];
  const assignee = input.assigneeId ? (s.users.get(input.assigneeId) ?? null) : null;
  if (input.assigneeId && !assignee) fieldErrors.assigneeId = ['Select a valid assignee.'];
  if (Object.keys(fieldErrors).length) return validationError(fieldErrors);

  const id = `INC-${s.counters.incident++}`;
  const createdAt = new Date().toISOString();
  const activity: IncidentActivity[] = [{ id: nextActivityId(), incidentId: id, type: 'created', actor, createdAt }];
  if (assignee) {
    activity.push({
      id: nextActivityId(),
      incidentId: id,
      type: 'assignee_changed',
      actor,
      from: null,
      to: assignee,
      createdAt,
    });
  }

  const incident: Incident = {
    id,
    title: input.title,
    description: input.description,
    status: input.status,
    severity: input.severity,
    service: input.service,
    assignee,
    createdAt,
    updatedAt: createdAt,
    version: activity.length,
    notes: [],
    activity,
  };

  s.incidents.set(id, incident);
  if (idempotencyKey) s.idempotencyKeys.set(idempotencyKey, id);
  publishEvent({ type: 'incident.created', actor, incident: clone(incident) });
  return ok(clone(incident));
}

export function updateIncidentStatus(
  id: string,
  { status, version }: { status: IncidentStatus; version?: number | undefined },
  actor: UserSummary,
): DbResult<UpdateStatusResponse> {
  const incident = db().incidents.get(id);
  if (!incident) return notFound();
  if (version !== undefined && version !== incident.version) return versionConflict(incident);

  const from = incident.status;
  if (from !== status) {
    if (!canTransition(from, status)) {
      return {
        ok: false,
        status: 400,
        body: { code: 'INVALID_STATUS_TRANSITION', message: `An incident cannot move from ${from} to ${status}.` },
      };
    }
    incident.status = status;
    const at = touch(incident, { bumpVersion: true });
    incident.activity.push({ id: nextActivityId(), incidentId: id, type: 'status_changed', actor, from, to: status, createdAt: at });
    publishEvent({
      type: 'incident.updated',
      actor,
      incident: { id, status, updatedAt: at, version: incident.version },
    });
  }

  return ok({ id, status: incident.status, updatedAt: incident.updatedAt, version: incident.version });
}

export function assignIncident(
  id: string,
  { assigneeId, version }: { assigneeId: string | null; version?: number | undefined },
  actor: UserSummary,
): DbResult<Incident> {
  const s = db();
  const incident = s.incidents.get(id);
  if (!incident) return notFound();
  if (version !== undefined && version !== incident.version) return versionConflict(incident);

  const next = assigneeId === null ? null : s.users.get(assigneeId);
  if (next === undefined) {
    return validationError({ assigneeId: ['Select a valid assignee.'] }, 'The selected user does not exist.');
  }

  if ((incident.assignee?.id ?? null) !== (next?.id ?? null)) {
    const from = incident.assignee;
    incident.assignee = next;
    const at = touch(incident, { bumpVersion: true });
    incident.activity.push({ id: nextActivityId(), incidentId: id, type: 'assignee_changed', actor, from, to: next, createdAt: at });
    publishEvent({
      type: 'incident.assigned',
      actor,
      incident: { id, assignee: clone(next), updatedAt: at, version: incident.version },
    });
  }

  return ok(clone(incident));
}

export function addNote(id: string, message: string, author: UserSummary): DbResult<IncidentNote> {
  const s = db();
  const incident = s.incidents.get(id);
  if (!incident) return notFound();

  const createdAt = touch(incident, { bumpVersion: false });
  const note: IncidentNote = { id: `note-${s.counters.note++}`, incidentId: id, author, message, createdAt };
  incident.notes.push(note);
  publishEvent({ type: 'incident.note_added', actor: author, incident: { id, updatedAt: createdAt }, note: clone(note) });
  return ok(clone(note));
}

/**
 * Another user saved the incident just before this request landed: the
 * version moves on, so a request carrying the old version gets a real 409.
 */
export function simulateConcurrentEdit(id: string, actor: UserSummary): void {
  const incident = db().incidents.get(id);
  if (!incident) return;
  const at = touch(incident, { bumpVersion: true });
  publishEvent({
    type: 'incident.updated',
    actor,
    incident: { id, status: incident.status, updatedAt: at, version: incident.version },
  });
}
