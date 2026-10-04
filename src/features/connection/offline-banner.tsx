import { useIsMutating } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAnnounce } from '@/components/announcer';
import { formatNumber } from '@/lib/format';
import { useOnline } from '@/lib/online';

const changes = (count: number) => `${formatNumber(count)} ${count === 1 ? 'change' : 'changes'}`;

/**
 * Says when the app is offline and how many changes are waiting to be sent.
 * Changes made offline show straight away (optimistic updates) and TanStack
 * Query sends them in order once the connection is back. They only live in
 * this tab, so closing it with changes waiting asks for confirmation first.
 */
export function OfflineBanner() {
  const online = useOnline();
  const waiting = useIsMutating({ predicate: (mutation) => mutation.state.isPaused });
  const announce = useAnnounce();
  const wasOnline = useRef(online);
  // By the time the reconnect renders, TanStack Query has already resumed the
  // waiting changes, so remember how many there were while offline.
  const waitingWhileOffline = useRef(0);

  useEffect(() => {
    if (!online) waitingWhileOffline.current = waiting;
  }, [online, waiting]);

  useEffect(() => {
    if (wasOnline.current === online) return;
    wasOnline.current = online;
    if (!online) {
      announce("You're offline. Changes you make will be sent when the connection is back.");
      return;
    }
    const sending = waitingWhileOffline.current;
    waitingWhileOffline.current = 0;
    toast.success('Back online', {
      description: sending ? `Sending ${changes(sending)} made while offline.` : undefined,
    });
  }, [online, announce]);

  useEffect(() => {
    if (!waiting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [waiting]);

  if (online) return null;

  return (
    <div className="border-b border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <p className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm sm:px-6">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        <span>
          <span className="font-medium">You&apos;re offline.</span>{' '}
          {waiting
            ? `${changes(waiting)} waiting to be sent when the connection is back.`
            : 'You can keep working: changes will be sent when the connection is back.'}
        </span>
      </p>
    </div>
  );
}
