/** In-memory pub/sub connecting database writes to open SSE streams. */
import type { IncidentEvent } from '@/api/schemas';

type Listener = (event: IncidentEvent) => void;

const listeners = new Set<Listener>();

export function publishEvent(event: IncidentEvent): void {
  listeners.forEach((listener) => listener(event));
}

export function subscribeToEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscriberCount(): number {
  return listeners.size;
}
