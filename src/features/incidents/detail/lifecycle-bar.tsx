import { useSyncExternalStore } from 'react';
import type { Incident } from '@/api/schemas';
import { Eyebrow } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { StatusIcon } from '../components/badges';
import { STATUS_LABELS } from '../labels';
import { incidentLifecycle, type Phase } from './lifecycle';

const PHASE_COLOR: Record<Phase['status'], string> = {
  triggered: 'bg-rose-500',
  acknowledged: 'bg-amber-400',
  investigating: 'bg-sky-500',
};

const ORDER: Phase['status'][] = ['triggered', 'acknowledged', 'investigating'];

// One shared clock that ticks every 30 seconds, so an open incident's bar keeps growing.
const TICK_MS = 30_000;
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    // The clock may have been idle for a while; start from the real time.
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      for (const notify of listeners) notify();
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** How long the incident spent in each status, as one bar plus the same numbers in words. */
export function LifecycleBar({ incident }: { incident: Incident }) {
  const at = useSyncExternalStore(subscribe, () => now);
  const { phases, totals, duration, resolved } = incidentLifecycle(incident, at);
  if (!phases.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Eyebrow as="h4">Time in each status</Eyebrow>
        <p className="text-xs text-muted-foreground">
          {resolved ? 'Resolved after ' : 'Open for '}
          <span className="font-medium text-foreground tabular-nums">{formatDuration(duration)}</span>
          {resolved ? '' : ' so far'}
        </p>
      </div>
      {/* The bar shows the order; the list below says the same in words. */}
      <div aria-hidden className="flex h-2 gap-px overflow-hidden rounded-sm bg-muted">
        {phases.map((phase) => (
          <span
            key={phase.start}
            className={cn('h-full min-w-0.5', PHASE_COLOR[phase.status])}
            style={{ width: `${((phase.end - phase.start) / duration) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {ORDER.filter((status) => totals[status] !== undefined).map((status) => (
          <li key={status} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn('size-2 rounded-sm', PHASE_COLOR[status])} />
            <StatusIcon status={status} className="size-3.5" />
            {STATUS_LABELS[status]}
            <span className="font-medium text-foreground tabular-nums">{formatDuration(totals[status] ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
