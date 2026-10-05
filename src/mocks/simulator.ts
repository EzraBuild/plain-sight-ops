/**
 * Simulated teammates working the queue in the background. Their changes flow
 * through the same db commands as real requests, so they bump versions (which
 * makes 409 conflicts genuine) and reach the UI over SSE.
 *
 * Runs only while at least one SSE client is connected.
 */
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { INCIDENT_SEVERITIES, STATUS_TRANSITIONS } from '@/domain/incident';
import { ALERTING_USER, CURRENT_USER, TEAM_USERS } from './data/catalog';
import { addNote, createIncident, listIncidents, updateIncidentStatus } from './db';
import { runtimeRandom as random } from './random';
import { generateDescription, generateNoteMessage, generateTitle, serviceNames } from './seed';
import { getMockSettings } from './settings';

const MIN_INTERVAL_MS = 12_000;
const MAX_INTERVAL_MS = 30_000;

function tick(): void {
  const action = random.weighted([
    ['progress', 5],
    ['note', 3],
    ['create', 2],
  ] as const);

  if (action === 'create') {
    const service = random.pick(serviceNames());
    createIncident(
      {
        title: generateTitle(random, service),
        description: generateDescription(random, service),
        status: 'triggered',
        severity: random.pick(INCIDENT_SEVERITIES),
        service,
        assigneeId: null,
      },
      ALERTING_USER,
    );
    return;
  }

  // Leave the current user's own incidents alone; conflicts there would feel random.
  const candidates = listIncidents({
    ...DEFAULT_LIST_QUERY,
    status: ['triggered', 'acknowledged', 'investigating'],
    pageSize: 100,
  }).items.filter((incident) => incident.assignee?.id !== CURRENT_USER.id);
  if (!candidates.length) return;

  const target = random.pick(candidates);
  const actor = target.assignee ?? random.pick(TEAM_USERS);

  if (action === 'note') {
    addNote(target.id, generateNoteMessage(random, target.service), actor);
    return;
  }
  const [next] = STATUS_TRANSITIONS[target.status];
  if (next) updateIncidentStatus(target.id, { status: next }, actor);
}

let timer: ReturnType<typeof setTimeout> | undefined;
let retainCount = 0;

function scheduleNext(): void {
  timer = setTimeout(() => {
    if (getMockSettings().simulateActivity) tick();
    if (retainCount > 0) scheduleNext();
  }, random.int(MIN_INTERVAL_MS, MAX_INTERVAL_MS));
}

/** For trying out alerts: the on-call system pages a new critical incident right now. */
export function pageCriticalIncident(): void {
  const service = random.pick(serviceNames());
  createIncident(
    {
      title: generateTitle(random, service),
      description: generateDescription(random, service),
      status: 'triggered',
      severity: 'critical',
      service,
      assigneeId: null,
    },
    ALERTING_USER,
  );
}

/** Starts the simulator on first use; the returned function releases it. */
export function retainSimulator(): () => void {
  retainCount += 1;
  if (retainCount === 1) scheduleNext();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    retainCount -= 1;
    if (retainCount === 0) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}
