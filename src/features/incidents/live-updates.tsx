import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { IncidentEvent } from '@/api/schemas';
import { useIncidentEvents, type LiveStatus } from './api/realtime';

type Listener = (event: IncidentEvent) => void;

interface LiveUpdates {
  status: LiveStatus;
  /** Returns an unsubscribe function. */
  subscribe: (listener: Listener) => () => void;
}

const LiveUpdatesContext = createContext<LiveUpdates | null>(null);

/** Opens the single event stream for the whole app and fans events out to subscribers. */
export function LiveUpdatesProvider({ children }: { children: ReactNode }) {
  const [listeners] = useState(() => new Set<Listener>());
  const status = useIncidentEvents((event) => listeners.forEach((listener) => listener(event)));

  const subscribe = useCallback(
    (listener: Listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [listeners],
  );

  const value = useMemo(() => ({ status, subscribe }), [status, subscribe]);
  return <LiveUpdatesContext value={value}>{children}</LiveUpdatesContext>;
}

export function useLiveUpdates(): LiveUpdates {
  const value = use(LiveUpdatesContext);
  if (!value) throw new Error('useLiveUpdates must be used inside LiveUpdatesProvider');
  return value;
}
