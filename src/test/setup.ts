import '@testing-library/jest-dom/vitest';
import { onlineManager } from '@tanstack/react-query';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { resetDb } from '@/mocks/db';
import { configureMock, DETERMINISTIC_SETTINGS } from '@/mocks/settings';
import { TEST_NOW, TEST_SEED } from './constants';
import { server } from './msw-server';

// The default 1 s is too tight for full-app renders on slower machines.
configure({ asyncUtilTimeout: 10_000 });

// jsdom doesn't implement ResizeObserver, which Radix uses to position popovers.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (!('ResizeObserver' in globalThis)) {
  Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, configurable: true, writable: true });
}

// jsdom also lacks scrollIntoView, which cmdk calls to keep the highlighted command in view.
if (!('scrollIntoView' in Element.prototype)) {
  Object.assign(Element.prototype, { scrollIntoView() {} });
}

// jsdom doesn't implement pointer capture either, which Sonner uses when a toast's button is pressed.
if (!('setPointerCapture' in Element.prototype)) {
  Object.assign(Element.prototype, {
    setPointerCapture() {},
    releasePointerCapture() {},
    hasPointerCapture: () => false,
  });
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

beforeEach(() => {
  configureMock({ ...DETERMINISTIC_SETTINGS });
  resetDb({ seed: TEST_SEED, now: TEST_NOW });
});

afterEach(() => {
  // Vitest runs without globals, so Testing Library can't register its own cleanup.
  cleanup();
  // Online state is global to TanStack Query; a test that ends offline mustn't leak into the next one.
  onlineManager.setOnline(true);
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  server.resetHandlers();
  server.events.removeAllListeners();
});

afterAll(() => server.close());
