/**
 * A terminal-style log of changes as they happen, from the live event stream:
 * teammates' changes and your own, newest at the bottom. Incident ids open the
 * incident over the list.
 */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { IncidentEvent } from '@/api/schemas';
import { focusRing } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { CURRENT_USER } from '@/lib/session';
import { STATUS_LABELS } from '../labels';
import { useLiveUpdates } from '../live-updates';

const MAX_ENTRIES = 8;
// 24-hour, like a terminal log.
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export interface FeedEntry {
  key: string;
  at: Date;
  actor: string;
  action: string;
  incidentId: string;
  detail?: string;
}

const nameOf = (user: { id: string; name: string }) => (user.id === CURRENT_USER.id ? 'You' : user.name);

/** One line for one event, worded from the point of view of whoever is reading. */
export function describeEvent(event: IncidentEvent, at: Date, sequence: number): FeedEntry {
  const base = { key: `${sequence}`, at, actor: nameOf(event.actor), incidentId: event.incident.id };
  switch (event.type) {
    case 'incident.created':
      return { ...base, action: 'opened', detail: event.incident.title };
    case 'incident.updated':
      return { ...base, action: 'moved', detail: `to ${STATUS_LABELS[event.incident.status]}` };
    case 'incident.assigned': {
      const { assignee } = event.incident;
      if (!assignee) return { ...base, action: 'unassigned' };
      if (assignee.id === event.actor.id) return { ...base, action: 'took' };
      return { ...base, action: 'assigned', detail: `to ${assignee.id === CURRENT_USER.id ? 'you' : assignee.name}` };
    }
    case 'incident.note_added':
      return { ...base, action: 'added a note to' };
  }
}

export function ActivityFeed() {
  const { status, subscribe } = useLiveUpdates();
  const { search } = useLocation();
  const [entries, setEntries] = useState<FeedEntry[]>([]);
  // Gives every line its own key, even when several events arrive before a re-render.
  const sequence = useRef(0);

  const onEvent = useEffectEvent((event: IncidentEvent) => {
    const entry = describeEvent(event, new Date(), sequence.current);
    sequence.current += 1;
    setEntries((current) => [...current, entry].slice(-MAX_ENTRIES));
  });
  useEffect(() => subscribe(onEvent), [subscribe]);

  const listening = status === 'live';

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        <Eyebrow as="h3">Live activity</Eyebrow>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-widest text-muted-foreground uppercase">
          <span
            aria-hidden
            className={cn('size-1.5 rounded-full', listening ? 'bg-emerald-500 motion-safe:animate-pulse' : 'bg-neutral-400')}
          />
          {listening ? 'Listening' : 'Not connected'}
        </span>
      </div>
      <ol aria-label="Live activity" className="mt-auto space-y-1 font-mono text-xs">
        {entries.map((entry) => (
          <li key={entry.key} className="flex min-w-0 gap-2 motion-safe:animate-feed-in">
            <time dateTime={entry.at.toISOString()} className="shrink-0 text-muted-foreground tabular-nums">
              {timeFormat.format(entry.at)}
            </time>
            <span className="min-w-0 truncate text-muted-foreground">
              <span className="text-foreground">{entry.actor}</span> {entry.action}{' '}
              <Link
                to={{ pathname: `/incidents/${entry.incidentId}`, search }}
                className={cn('rounded-sm text-foreground underline-offset-2 hover:underline', focusRing)}
              >
                {entry.incidentId}
              </Link>
              {entry.detail && <span> {entry.detail}</span>}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-2 text-muted-foreground">
          <span aria-hidden className="text-foreground">
            &gt;
          </span>
          {!entries.length && <span>Waiting for changes from your team</span>}
          <span aria-hidden className="inline-block h-3.5 w-1.5 bg-foreground motion-safe:animate-blink" />
        </li>
      </ol>
    </div>
  );
}
