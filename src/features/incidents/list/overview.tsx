/**
 * Four cards above the list: what's open, what needs a first response, how
 * quickly the team responds, and how busy the last day has been. The first
 * two also filter the list.
 */
import { RefreshCw } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { IncidentListQuery } from '@/api/list-query';
import type { IncidentStats } from '@/api/schemas';
import { Button } from '@/components/ui/button';
import { CornerMarks, DotField, Hatch } from '@/components/ui/decor';
import { Eyebrow, Notice, Skeleton } from '@/components/ui/feedback';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES, isActiveStatus, type IncidentSeverity, type IncidentStatus } from '@/domain/incident';
import { cn } from '@/lib/cn';
import { formatDuration, formatNumber } from '@/lib/format';
import { useIncidentStats } from '../api/queries';
import { ActivityFeed } from './activity-feed';
import { ActivityHeatmap } from './activity-heatmap';
import { SeverityIcon } from '../components/badges';
import { SEVERITY_LABELS } from '../labels';
import type { ListQueryUpdate } from './use-list-query';

const OPEN_STATUSES = INCIDENT_STATUSES.filter(isActiveStatus);
const HOUR_MS = 60 * 60 * 1000;
const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

const SEVERITY_BAR: Record<IncidentSeverity, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-amber-400',
  low: 'bg-neutral-400 dark:bg-neutral-500',
};

const sameStatuses = (a: readonly IncidentStatus[], b: readonly IncidentStatus[]) =>
  a.length === b.length && a.every((status) => b.includes(status));

/**
 * A bordered card with the decorative corners, hatch and dot field. `isolate`
 * keeps the decoration (z -10) above the card's background but behind its content.
 * `seed` gives each card its own pattern of lit dots.
 */
function Card({ children, seed, className }: { children: ReactNode; seed: number; className?: string }) {
  return (
    <div className={cn('relative isolate h-full rounded-lg border bg-card p-4', className)}>
      <Hatch className="-z-10" />
      <DotField seed={seed} className="-z-10" />
      <CornerMarks />
      {children}
    </div>
  );
}

/** A card whose title is a toggle button stretched over the whole card. */
function FilterCard({
  title,
  value,
  pressed,
  onToggle,
  seed,
  children,
}: {
  title: string;
  value: number;
  pressed: boolean;
  onToggle: () => void;
  seed: number;
  children: ReactNode;
}) {
  const valueId = useId();
  return (
    <Card
      seed={seed}
      className={cn(
        'transition-colors hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
        pressed && 'border-foreground bg-muted',
      )}
    >
      <h3>
        <button
          type="button"
          aria-pressed={pressed}
          aria-describedby={valueId}
          onClick={onToggle}
          className="text-left font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase outline-none after:absolute after:inset-0 after:rounded-lg"
        >
          {title}
        </button>
      </h3>
      <p id={valueId} className="mt-2 text-2xl font-medium tracking-tight text-foreground tabular-nums">
        {formatNumber(value)}
      </p>
      {children}
    </Card>
  );
}

function SeverityBreakdown({ counts, total }: { counts: Record<IncidentSeverity, number>; total: number }) {
  return (
    <>
      <div className="mt-3 flex h-1.5 gap-px overflow-hidden rounded-full bg-muted" aria-hidden>
        {INCIDENT_SEVERITIES.map((severity) =>
          counts[severity] ? (
            <span
              key={severity}
              className={cn('h-full', SEVERITY_BAR[severity])}
              style={{ width: `${(counts[severity] / Math.max(total, 1)) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {INCIDENT_SEVERITIES.map((severity) => (
          <li key={severity} className="inline-flex items-center gap-1">
            <SeverityIcon severity={severity} className="size-3.5" />
            {SEVERITY_LABELS[severity]}
            <span className="font-medium text-foreground tabular-nums">{formatNumber(counts[severity])}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** One bar per hour, oldest first. The chart is described in words for screen readers. */
function HourlyChart({ counts, firstHour }: { counts: number[]; firstHour: number }) {
  const busiest = Math.max(...counts);
  const busiestHour = hourFormat.format(new Date(firstHour + counts.indexOf(busiest) * HOUR_MS));
  const label = busiest
    ? `New incidents per hour over the last 24 hours. The busiest hour, from ${busiestHour}, had ${busiest}.`
    : 'No new incidents in the last 24 hours.';

  return (
    <svg viewBox={`0 0 ${counts.length * 4} 32`} preserveAspectRatio="none" role="img" aria-label={label} className="mt-3 h-8 w-full">
      {counts.map((count, index) => {
        const height = count ? Math.max(3, (count / Math.max(busiest, 1)) * 32) : 1;
        return (
          <rect
            key={index}
            x={index * 4 + 0.5}
            y={32 - height}
            width={3}
            height={height}
            rx={0.5}
            className={count ? 'fill-foreground/70' : 'fill-border'}
          />
        );
      })}
    </svg>
  );
}

function ResponseTimes({ stats, seed }: { stats: IncidentStats; seed: number }) {
  const rows = [
    ['To acknowledge', stats.meanTimeToAcknowledgeMs],
    ['To resolve', stats.meanTimeToResolveMs],
  ] as const;
  return (
    <Card seed={seed}>
      <Eyebrow as="h3">Average, last 7 days</Eyebrow>
      <dl className="mt-2 space-y-1.5">
        {rows.map(([label, ms]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-medium tracking-tight whitespace-nowrap text-foreground tabular-nums">
              {ms === null ? 'No data' : formatDuration(ms)}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

interface IncidentOverviewProps {
  query: IncidentListQuery;
  onChange: (update: ListQueryUpdate) => void;
}

export function IncidentOverview({ query, onChange }: IncidentOverviewProps) {
  const headingId = useId();
  const stats = useIncidentStats();

  if (stats.isPending) {
    return (
      <div role="status" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <span className="sr-only">Loading the overview</span>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!stats.data) {
    return (
      <Notice tone="warning">
        <p>Couldn&apos;t load the overview.</p>
        <Button size="sm" onClick={() => void stats.refetch()}>
          <RefreshCw className="size-3.5" aria-hidden />
          Try again
        </Button>
      </Notice>
    );
  }

  const { data } = stats;
  const showingOpen = sameStatuses(query.status, OPEN_STATUSES);
  const showingTriggered = sameStatuses(query.status, ['triggered']);
  const { start, counts } = data.createdPerHour;
  // The overview's 24-hour card uses the last day of the 7-day hourly counts.
  const lastDay = counts.slice(-24);
  const lastDayStart = Date.parse(start) + (counts.length - lastDay.length) * HOUR_MS;
  const newToday = lastDay.reduce((sum, count) => sum + count, 0);

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        Overview
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <li>
          <FilterCard
            title="Open"
            value={data.open.total}
            pressed={showingOpen}
            onToggle={() => onChange({ status: showingOpen ? [] : OPEN_STATUSES })}
            seed={1}
          >
            <SeverityBreakdown counts={data.open.bySeverity} total={data.open.total} />
          </FilterCard>
        </li>
        <li>
          <FilterCard
            title="Needs acknowledgement"
            value={data.byStatus.triggered}
            pressed={showingTriggered}
            onToggle={() => onChange({ status: showingTriggered ? [] : ['triggered'] })}
            seed={2}
          >
            <p className="mt-3 text-xs text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">{formatNumber(data.open.unassigned)}</span> open
              and unassigned
            </p>
          </FilterCard>
        </li>
        <li>
          <ResponseTimes stats={data} seed={3} />
        </li>
        <li>
          <Card seed={4}>
            <Eyebrow as="h3">New, last 24 hours</Eyebrow>
            <p className="mt-2 text-2xl font-medium tracking-tight text-foreground tabular-nums">{formatNumber(newToday)}</p>
            <HourlyChart counts={lastDay} firstHour={lastDayStart} />
          </Card>
        </li>
        <li className="col-span-2">
          <Card seed={5}>
            <Eyebrow as="h3" className="mb-3">
              New incidents, last 7 days
            </Eyebrow>
            <ActivityHeatmap
              hourly={data.createdPerHour}
              createdFrom={query.createdFrom}
              createdTo={query.createdTo}
              onSelect={onChange}
            />
          </Card>
        </li>
        <li className="col-span-2">
          <Card seed={6}>
            <ActivityFeed />
          </Card>
        </li>
      </ul>
    </section>
  );
}
