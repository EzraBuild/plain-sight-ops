/**
 * Opt-in alerts for new critical incidents. With the tab in the background
 * they arrive as system notifications; with it open, as a toast, since a
 * notification would only repeat what's on screen. Clicking either opens the
 * incident.
 */
import { BellOff, BellRing } from 'lucide-react';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { IncidentEvent } from '@/api/schemas';
import { IconButton } from '@/components/ui/button';
import { CURRENT_USER } from '@/lib/session';
import { useLiveUpdates } from '@/features/incidents/live-updates';

const PREFERENCE_KEY = 'plainsightops.desktop-alerts';

const supported = () => typeof window !== 'undefined' && 'Notification' in window;

const listeners = new Set<() => void>();

function readPreference(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writePreference(on: boolean) {
  try {
    localStorage.setItem(PREFERENCE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage unavailable: the choice lasts until reload.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** On only when the user turned it on and the browser still allows notifications. */
function useAlertsOn(): boolean {
  const preferred = useSyncExternalStore(subscribe, readPreference, () => false);
  return preferred && supported() && Notification.permission === 'granted';
}

async function turnOn() {
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') {
    toast.error("Notifications are blocked for this site", {
      description: "Allow them in your browser's site settings, then turn alerts on again.",
    });
    return;
  }
  writePreference(true);
  toast.success('Alerts on', { description: "You'll be alerted about each new critical incident." });
}

/** The bell in the header. Hidden where the browser has no notifications. */
export function DesktopAlertsToggle() {
  const on = useAlertsOn();
  if (!supported()) return null;
  return (
    <IconButton
      label={on ? 'Turn off alerts for new critical incidents' : 'Turn on alerts for new critical incidents'}
      aria-pressed={on}
      onClick={() => (on ? writePreference(false) : void turnOn())}
      className="hidden sm:inline-flex"
    >
      {on ? <BellRing className="size-4" aria-hidden /> : <BellOff className="size-4 text-muted-foreground" aria-hidden />}
    </IconButton>
  );
}

/** Listens for new critical incidents while alerts are on. Renders nothing. */
export function CriticalIncidentAlerts() {
  const on = useAlertsOn();
  const { subscribe: onLiveEvent } = useLiveUpdates();
  const navigate = useNavigate();

  const alert = useEffectEvent((event: IncidentEvent) => {
    if (event.type !== 'incident.created' || event.incident.severity !== 'critical') return;
    // You know about the ones you report yourself.
    if (event.actor.id === CURRENT_USER.id) return;
    const { id, title } = event.incident;
    const open = () => void navigate(`/incidents/${id}`);

    if (document.visibilityState === 'hidden') {
      const notification = new Notification(`New critical incident: ${id}`, { body: title, tag: id, icon: '/favicon.svg' });
      notification.onclick = () => {
        window.focus();
        open();
        notification.close();
      };
      return;
    }
    toast.warning(`New critical incident: ${id}`, { description: title, action: { label: 'Open', onClick: open } });
  });

  useEffect(() => (on ? onLiveEvent(alert) : undefined), [on, onLiveEvent]);
  return null;
}
