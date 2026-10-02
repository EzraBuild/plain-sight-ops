import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { resetDb } from '@/mocks/db';
import { configureMock, DETERMINISTIC_SETTINGS } from '@/mocks/settings';
import { TEST_NOW, TEST_SEED } from './constants';
import { server } from './msw-server';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

beforeEach(() => {
  configureMock({ ...DETERMINISTIC_SETTINGS });
  resetDb({ seed: TEST_SEED, now: TEST_NOW });
});

afterEach(() => {
  // Vitest runs without globals, so Testing Library can't register its own cleanup.
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());
