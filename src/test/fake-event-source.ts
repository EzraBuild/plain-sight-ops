import { act } from '@testing-library/react';
import type { IncidentEvent } from '@/api/schemas';

/**
 * Stands in for the browser's EventSource (jsdom has none) so a test can push
 * events through the real pipeline: useIncidentEvents, the live updates
 * provider and whatever subscribes to it. Install with
 * vi.stubGlobal('EventSource', FakeEventSource).
 */
export class FakeEventSource {
  static readonly CLOSED = 2;
  static current: FakeEventSource | undefined;
  readyState = 1;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, ((message: MessageEvent) => void)[]>();

  constructor() {
    FakeEventSource.current = this;
    setTimeout(() => this.onopen?.(), 0);
  }

  addEventListener(type: string, listener: (message: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** Delivers an event to the open stream, as the server would. */
  static emit(event: IncidentEvent) {
    act(() => {
      for (const listener of FakeEventSource.current?.listeners.get(event.type) ?? []) {
        listener(new MessageEvent(event.type, { data: JSON.stringify(event) }));
      }
    });
  }
}
