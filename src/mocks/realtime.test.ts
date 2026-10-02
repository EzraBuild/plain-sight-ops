/**
 * The SSE endpoint, read as a raw text/event-stream. jsdom has no EventSource
 * and msw's sse() only checks that one exists, so an empty stub is enough.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { incidentEventSchema } from '@/api/schemas';
import { server } from '@/test/msw-server';
import { createRealtimeHandlers } from './handlers';

beforeEach(() => {
  vi.stubGlobal('EventSource', class {});
  server.use(...createRealtimeHandlers());
});

/** Parses `event:`/`data:` frames out of a raw SSE buffer. */
function parseFrames(buffer: string) {
  return buffer
    .split('\n\n')
    .filter(Boolean)
    .map((frame) => {
      const lines = frame.split('\n');
      const field = (name: string) =>
        lines
          .filter((line) => line.startsWith(`${name}:`))
          .map((line) => line.slice(name.length + 1))
          .join('\n');
      return { event: field('event'), data: field('data'), retry: field('retry') };
    });
}

it('streams a named, schema-valid event when an incident changes', async () => {
  const origin = window.location.origin;
  const connection = new AbortController();
  const response = await fetch(`${origin}/api/incidents/events`, {
    headers: { Accept: 'text/event-stream' },
    signal: connection.signal,
  });
  expect(response.headers.get('content-type')).toBe('text/event-stream');
  const body = response.body;
  if (!body) throw new Error('SSE response has no body');
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();

  await fetch(`${origin}/api/incidents/INC-1042/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Streaming works.' }),
  });

  let buffer = '';
  while (!buffer.includes('event:incident.note_added')) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
  }
  connection.abort();

  const frames = parseFrames(buffer);
  expect(frames[0]?.retry).toBe('5000');

  const noteFrame = frames.find((frame) => frame.event === 'incident.note_added');
  expect(incidentEventSchema.parse(JSON.parse(noteFrame?.data ?? 'null'))).toMatchObject({
    type: 'incident.note_added',
    incident: { id: 'INC-1042' },
    note: { message: 'Streaming works.', author: { id: 'usr-current' } },
  });
});
