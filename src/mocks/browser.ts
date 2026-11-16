/**
 * Browser entry for the mock API. Loaded via dynamic import from main.tsx so
 * none of it ships in a build that targets a real backend.
 */
import { setupWorker } from 'msw/browser';
import { z } from 'zod';
import { ROLES } from '@/domain/permissions';
import { createRealtimeHandlers, handlers } from './handlers';
import { configureMock, REALISTIC_SETTINGS, subscribeToMockSettings, type MockSettings } from './settings';

const STORAGE_KEY = 'plainsightops.mock-settings';

const probability = z.number().min(0).max(1);
const persistedSettingsSchema = z
  .object({
    latency: z.object({ min: z.number().min(0).max(10_000), max: z.number().min(0).max(10_000) }),
    failureRate: probability,
    conflictRate: probability,
    simulateActivity: z.boolean(),
    role: z.enum(ROLES),
  })
  .partial();

/** Storage is user-controlled input: validate it, and never let it break startup. */
function loadPersistedSettings(): Partial<MockSettings> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? persistedSettingsSchema.safeParse(JSON.parse(raw)) : undefined;
    return parsed?.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function persistSettings({ latency, failureRate, conflictRate, simulateActivity, role }: MockSettings): void {
  try {
    // Being offline isn't saved: a reload should come back with a connection.
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ latency, failureRate, conflictRate, simulateActivity, role }));
  } catch {
    // Storage unavailable (private mode, quota). Settings just won't persist.
  }
}

export async function startMockApi(): Promise<void> {
  configureMock({ ...REALISTIC_SETTINGS, ...loadPersistedSettings() });
  subscribeToMockSettings(persistSettings);

  await setupWorker(...createRealtimeHandlers(), ...handlers).start({
    onUnhandledRequest: 'bypass',
    quiet: import.meta.env.PROD,
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  });
}
