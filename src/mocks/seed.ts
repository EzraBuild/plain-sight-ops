/**
 * Deterministic seed data: the same (seed, count, now) always yields the same
 * incidents, so screenshots, bug reports and tests are reproducible.
 */
import type { Incident, IncidentActivity, IncidentNote, UserSummary } from '@/api/schemas';
import type { IncidentSeverity, IncidentStatus } from '@/domain/incident';
import {
  ALERTING_USER,
  CURRENT_USER,
  DEPENDENCIES,
  DESCRIPTION_CONTEXT,
  DESCRIPTION_DETECTION,
  DESCRIPTION_IMPACT,
  MARKUP_NOTE_MESSAGE,
  NOTE_MESSAGES,
  REGIONS,
  SERVICES,
  TEAM_USERS,
  TITLE_TEMPLATES,
} from './data/catalog';
import { createRandom, type Random } from './random';

export const DEFAULT_SEED = 1042;
export const DEFAULT_INCIDENT_COUNT = 1200;
export const FIRST_INCIDENT_NUMBER = 1001;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const HISTORY = 90 * DAY;

/** The happy path every seeded incident walks along, up to its current status. */
const STATUS_PATH: readonly IncidentStatus[] = ['triggered', 'acknowledged', 'investigating', 'resolved'];

const SEVERITY_DISTRIBUTION: readonly (readonly [IncidentSeverity, number])[] = [
  ['critical', 7],
  ['high', 20],
  ['medium', 40],
  ['low', 33],
];

/** Typical time-to-resolve range by severity, in minutes. */
const RESOLUTION_MINUTES: Record<IncidentSeverity, readonly [number, number]> = {
  critical: [30, 6 * 60],
  high: [60, 12 * 60],
  medium: [2 * 60, 2 * 24 * 60],
  low: [4 * 60, 5 * 24 * 60],
};

export interface SeedOptions {
  seed?: number;
  count?: number;
  /** Anchor for all generated timestamps (epoch ms). */
  now?: number;
}

export interface SeedData {
  incidents: Incident[];
  /** Assignable users: the simulated current user plus the team. */
  users: UserSummary[];
  services: string[];
  counters: { incident: number; note: number; activity: number };
}

export function serviceNames(): string[] {
  return SERVICES.map(([name]) => name);
}

export function assignableUsers(): UserSummary[] {
  return [CURRENT_USER, ...TEAM_USERS];
}

// ---------------------------------------------------------------------------
// Text generation (also used by the activity simulator)
// ---------------------------------------------------------------------------

function fill(template: string, random: Random, service: string): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    switch (key) {
      case 'svc':
        return service;
      case 'region':
        return random.pick(REGIONS);
      case 'dep':
        return random.pick(DEPENDENCIES);
      case 'n':
        return String(random.int(2, 40));
      case 'version':
        return `v${random.int(1, 9)}.${random.int(0, 40)}.${random.int(0, 9)}`;
      default:
        return match;
    }
  });
}

function serviceKind(service: string) {
  return SERVICES.find(([name]) => name === service)?.[1] ?? 'api';
}

export function generateTitle(random: Random, service: string): string {
  return fill(random.pick(TITLE_TEMPLATES[serviceKind(service)]), random, service);
}

export function generateDescription(random: Random, service: string): string {
  return [DESCRIPTION_IMPACT, DESCRIPTION_DETECTION, DESCRIPTION_CONTEXT]
    .map((sentences) => fill(random.pick(sentences), random, service))
    .join(' ');
}

export function generateNoteMessage(random: Random, service: string): string {
  if (random.chance(0.01)) return MARKUP_NOTE_MESSAGE;
  return fill(random.pick(NOTE_MESSAGES), random, service);
}

// ---------------------------------------------------------------------------
// Incident generation
// ---------------------------------------------------------------------------

function pickStatus(random: Random, ageMs: number): IncidentStatus {
  if (ageMs > 3 * DAY) {
    return random.weighted([['resolved', 95], ['investigating', 3], ['acknowledged', 1.5], ['triggered', 0.5]]);
  }
  if (ageMs > 12 * HOUR) {
    return random.weighted([['resolved', 70], ['investigating', 15], ['acknowledged', 10], ['triggered', 5]]);
  }
  return random.weighted([['resolved', 20], ['investigating', 30], ['acknowledged', 25], ['triggered', 25]]);
}

/** `count` ascending timestamps in (start, end], at whole-second resolution. */
function spread(random: Random, start: number, end: number, count: number): number[] {
  const points = Array.from({ length: count }, () => start + random.next() * (end - start));
  return points.map((point) => Math.max(start + SECOND, Math.round(point / SECOND) * SECOND)).sort((a, b) => a - b);
}

const iso = (ms: number) => new Date(ms).toISOString();

export function generateSeed({
  seed = DEFAULT_SEED,
  count = DEFAULT_INCIDENT_COUNT,
  now = Date.now(),
}: SeedOptions = {}): SeedData {
  const random = createRandom(seed);
  const anchor = Math.floor(now / SECOND) * SECOND;
  const users = assignableUsers();
  const counters = { incident: FIRST_INCIDENT_NUMBER + count, note: 1, activity: 1 };

  // Skew creation times toward the recent past, oldest incident gets the lowest id.
  const createdTimes = Array.from({ length: count }, () => {
    const age = Math.max(2 * MINUTE, HISTORY * random.next() ** 1.8);
    return Math.round((anchor - age) / SECOND) * SECOND;
  }).sort((a, b) => a - b);

  const incidents = createdTimes.map((createdAt, index): Incident => {
    const id = `INC-${FIRST_INCIDENT_NUMBER + index}`;
    const [service] = random.pick(SERVICES);
    const severity = random.weighted(SEVERITY_DISTRIBUTION);
    const status = pickStatus(random, anchor - createdAt);
    const finalStep = STATUS_PATH.indexOf(status);
    const assignee = random.chance(status === 'triggered' ? 0.25 : 0.92) ? random.pick(users) : null;

    // When did the incident last change? Resolved ones follow a typical
    // time-to-resolve for their severity; active ones are still moving.
    const [minRes, maxRes] = RESOLUTION_MINUTES[severity];
    const lifecycleEnd =
      status === 'resolved'
        ? Math.min(createdAt + random.int(minRes, maxRes) * MINUTE, anchor)
        : createdAt + (anchor - createdAt) * (0.3 + random.next() * 0.7);
    const stepTimes = spread(random, createdAt, lifecycleEnd, finalStep);

    const activity: IncidentActivity[] = [
      { id: `act-${counters.activity++}`, incidentId: id, type: 'created', actor: ALERTING_USER, createdAt: iso(createdAt) },
    ];
    const responder = () => assignee ?? random.pick(TEAM_USERS);

    if (assignee && finalStep === 0) {
      // On-call routing assigned it straight away.
      activity.push({
        id: `act-${counters.activity++}`,
        incidentId: id,
        type: 'assignee_changed',
        actor: ALERTING_USER,
        from: null,
        to: assignee,
        createdAt: iso(Math.min(createdAt + 30 * SECOND, anchor)),
      });
    }

    stepTimes.forEach((at, stepIndex) => {
      const from = STATUS_PATH[stepIndex];
      const to = STATUS_PATH[stepIndex + 1];
      if (!from || !to) return;
      if (to === 'acknowledged' && assignee) {
        activity.push({
          id: `act-${counters.activity++}`,
          incidentId: id,
          type: 'assignee_changed',
          actor: assignee,
          from: null,
          to: assignee,
          createdAt: iso(at),
        });
      }
      activity.push({
        id: `act-${counters.activity++}`,
        incidentId: id,
        type: 'status_changed',
        actor: responder(),
        from,
        to,
        createdAt: iso(at),
      });
    });

    const noteCount = [0, random.int(0, 2), random.int(1, 4), random.int(1, 5)][finalStep] ?? 0;
    const notesFrom = stepTimes[0] ?? createdAt;
    const notes: IncidentNote[] = spread(random, notesFrom, Math.max(lifecycleEnd, notesFrom + MINUTE), noteCount).map(
      (at) => ({
        id: `note-${counters.note++}`,
        incidentId: id,
        author: random.chance(0.6) ? responder() : random.pick(TEAM_USERS),
        message: generateNoteMessage(random, service),
        createdAt: iso(Math.min(at, anchor)),
      }),
    );

    const lastChange = Math.max(
      createdAt,
      ...activity.map((entry) => Date.parse(entry.createdAt)),
      ...notes.map((n) => Date.parse(n.createdAt)),
    );

    return {
      id,
      title: generateTitle(random, service),
      description: generateDescription(random, service),
      status,
      severity,
      service,
      assignee,
      createdAt: iso(createdAt),
      updatedAt: iso(lastChange),
      version: activity.length,
      notes,
      activity,
    };
  });

  return { incidents, users, services: serviceNames(), counters };
}
