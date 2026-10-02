import { createContext, use, useCallback, useState, type ReactNode } from 'react';

type Announce = (message: string) => void;

const AnnouncerContext = createContext<Announce>(() => {});

/**
 * A polite live region for results that are otherwise only visible, such as
 * "Status changed to Resolved" after an optimistic update is confirmed.
 */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');

  const announce = useCallback<Announce>((text) => {
    // Clear first so the same message twice in a row is still read out.
    setMessage('');
    requestAnimationFrame(() => setMessage(text));
  }, []);

  return (
    <AnnouncerContext value={announce}>
      {children}
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
    </AnnouncerContext>
  );
}

export function useAnnounce(): Announce {
  return use(AnnouncerContext);
}
