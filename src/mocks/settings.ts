/**
 * Mock API behavior: global "chaos" settings plus per-request overrides.
 *
 * Global settings default to fully deterministic (no latency, no random
 * failures). The browser entry point opts into realistic behavior, so tests
 * never inherit flakiness by accident.
 *
 * Per-request overrides (development only, see docs/API.md):
 *   X-Mock-Delay: <ms>                       exact latency for this request
 *   X-Mock-Failure: 400|404|409|500|503|timeout|network
 *   X-Mock-Conflict: true                    simulate a concurrent edit (409)
 */
import type { Role } from '@/domain/permissions';
import { runtimeRandom } from './random';

export interface MockSettings {
  latency: { min: number; max: number };
  /** Probability (0 to 1) that any request fails with a 500. */
  failureRate: number;
  /** Probability (0 to 1) that a versioned mutation hits a concurrent edit (409). */
  conflictRate: number;
  /** Let simulated teammates change incidents in the background (SSE). */
  simulateActivity: boolean;
  /** The signed-in user's role, returned by GET /api/me and enforced on every change. */
  role: Role;
  /** No connection: every request fails like a dropped network. Not saved, so a reload is back online. */
  offline: boolean;
}

export const DETERMINISTIC_SETTINGS: Readonly<MockSettings> = Object.freeze({
  latency: Object.freeze({ min: 0, max: 0 }),
  failureRate: 0,
  conflictRate: 0,
  simulateActivity: false,
  role: 'admin',
  offline: false,
});

export const REALISTIC_SETTINGS: Readonly<MockSettings> = Object.freeze({
  latency: Object.freeze({ min: 200, max: 1200 }),
  failureRate: 0.03,
  conflictRate: 0.03,
  simulateActivity: true,
  role: 'admin',
  offline: false,
});

let settings: MockSettings = { ...DETERMINISTIC_SETTINGS };
const listeners = new Set<(settings: MockSettings) => void>();

export function getMockSettings(): Readonly<MockSettings> {
  return settings;
}

export function configureMock(patch: Partial<MockSettings>): void {
  settings = { ...settings, ...patch };
  listeners.forEach((listener) => listener(settings));
}

/**
 * Simulates losing or regaining the connection. Besides failing requests, it
 * fires the browser's own offline and online events, so the app reacts
 * exactly as it would to a real dropout.
 */
export function setMockOffline(offline: boolean): void {
  configureMock({ offline });
  window.dispatchEvent(new Event(offline ? 'offline' : 'online'));
}

export function subscribeToMockSettings(listener: (settings: MockSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---------------------------------------------------------------------------
// Per-request overrides
// ---------------------------------------------------------------------------

export const FORCED_FAILURES = ['400', '404', '409', '500', '503', 'timeout', 'network'] as const;
export type ForcedFailure = (typeof FORCED_FAILURES)[number];

export interface RequestOverrides {
  delay?: number;
  failure?: ForcedFailure;
  conflict: boolean;
}

const MAX_OVERRIDE_DELAY = 60_000;

export function readOverrides(headers: Headers): RequestOverrides {
  const rawDelay = Number(headers.get('x-mock-delay'));
  const rawFailure = headers.get('x-mock-failure')?.trim().toLowerCase();
  return {
    delay: Number.isFinite(rawDelay) && rawDelay > 0 ? Math.min(rawDelay, MAX_OVERRIDE_DELAY) : undefined,
    failure: FORCED_FAILURES.find((failure) => failure === rawFailure),
    conflict: headers.get('x-mock-conflict')?.trim().toLowerCase() === 'true',
  };
}

export function sampleLatency(): number {
  const { min, max } = settings.latency;
  return max <= min ? min : Math.round(min + runtimeRandom.next() * (max - min));
}

export function rollFailure(): boolean {
  return settings.failureRate > 0 && runtimeRandom.chance(settings.failureRate);
}

export function rollConflict(): boolean {
  return settings.conflictRate > 0 && runtimeRandom.chance(settings.conflictRate);
}
