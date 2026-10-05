import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchIncident } from '@/api/endpoints';
import type { IncidentEvent } from '@/api/schemas';
import { CURRENT_USER } from '@/lib/session';
import { renderApp } from '@/test/render-app';

/**
 * Stands in for the browser's EventSource so a test can push events through
 * the real pipeline: useIncidentEvents, the live updates provider, the feed.
 */
class FakeEventSource {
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

  emit(event: IncidentEvent) {
    for (const listener of this.listeners.get(event.type) ?? []) {
      listener(new MessageEvent(event.type, { data: JSON.stringify(event) }));
    }
  }
}

const TEAMMATE = { id: 'usr-12', name: 'Maya Chen', email: 'maya@example.com' };

const emit = (event: IncidentEvent) => act(() => FakeEventSource.current?.emit(event));
const feed = () => screen.getByRole('list', { name: 'Live activity' });
const lines = () => within(feed()).getAllByRole('listitem').slice(0, -1);

beforeEach(() => {
  FakeEventSource.current = undefined;
  vi.stubGlobal('EventSource', FakeEventSource);
});

describe('live activity feed', () => {
  it('waits for changes until the first one arrives', async () => {
    renderApp();
    expect(await screen.findByText('Listening')).toBeInTheDocument();
    expect(within(feed()).getByText('Waiting for changes from your team')).toBeInTheDocument();
  });

  it('writes each change as a line, oldest first, and links to the incident', async () => {
    const incident = await fetchIncident('INC-1042');
    const { user, currentUrl } = renderApp();
    await screen.findByText('Listening');
    const later = (seconds: number) => new Date(Date.parse(incident.updatedAt) + seconds * 1000).toISOString();

    emit({
      type: 'incident.updated',
      actor: TEAMMATE,
      incident: { id: incident.id, status: 'resolved', updatedAt: later(1), version: incident.version + 1 },
    });
    emit({
      type: 'incident.assigned',
      actor: TEAMMATE,
      incident: { id: incident.id, assignee: CURRENT_USER, updatedAt: later(2), version: incident.version + 2 },
    });
    emit({
      type: 'incident.note_added',
      actor: CURRENT_USER,
      incident: { id: incident.id, updatedAt: later(3) },
      note: { id: 'note-777', incidentId: incident.id, author: CURRENT_USER, message: 'On it.', createdAt: later(3) },
    });
    emit({ type: 'incident.created', actor: TEAMMATE, incident: { ...incident, id: 'INC-9001', title: 'Disk full on orders-db' } });

    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(lines().map((line) => line.textContent?.replace(/^\d{2}:\d{2}:\d{2}\s*/, ''))).toEqual([
      `Maya Chen moved ${incident.id} to Resolved`,
      `Maya Chen assigned ${incident.id} to you`,
      `You added a note to ${incident.id}`,
      'Maya Chen opened INC-9001 Disk full on orders-db',
    ]);
    expect(within(feed()).queryByText('Waiting for changes from your team')).not.toBeInTheDocument();

    await user.click(within(lines()[0] ?? feed()).getByRole('link', { name: incident.id }));
    await waitFor(() => expect(currentUrl()).toBe(`/incidents/${incident.id}`));
  });

  it('keeps only the latest eight lines', async () => {
    const incident = await fetchIncident('INC-1042');
    renderApp();
    await screen.findByText('Listening');

    for (let index = 1; index <= 10; index += 1) {
      emit({
        type: 'incident.note_added',
        actor: TEAMMATE,
        incident: { id: incident.id, updatedAt: incident.updatedAt },
        note: { id: `note-${index}`, incidentId: incident.id, author: TEAMMATE, message: `Note ${index}`, createdAt: incident.updatedAt },
      });
    }

    await waitFor(() => expect(lines()).toHaveLength(8));
  });
});
