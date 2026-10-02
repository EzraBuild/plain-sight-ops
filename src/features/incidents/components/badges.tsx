/**
 * Severity and status always pair an icon and a text label with the color,
 * so they never rely on color alone. Colors are checked in both themes by
 * `npm run check:contrast`.
 */
import { BellRing, CircleAlert, CircleCheck, Eye, Info, OctagonAlert, Search, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { IncidentSeverity, IncidentStatus } from '@/domain/incident';
import { cn } from '@/lib/cn';
import { SEVERITY_LABELS, STATUS_LABELS } from '../labels';

const badgeBase = 'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap';

const SEVERITY_STYLES: Record<IncidentSeverity, { icon: LucideIcon; className: string }> = {
  critical: {
    icon: OctagonAlert,
    className: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  },
  high: {
    icon: TriangleAlert,
    className:
      'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
  },
  medium: {
    icon: CircleAlert,
    className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  },
  low: {
    icon: Info,
    className:
      'border-neutral-200 bg-neutral-100 text-neutral-700 dark:border-neutral-500/30 dark:bg-neutral-500/20 dark:text-neutral-300',
  },
};

const STATUS_STYLES: Record<IncidentStatus, { icon: LucideIcon; className: string }> = {
  triggered: {
    icon: BellRing,
    className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
  },
  acknowledged: {
    icon: Eye,
    className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  },
  investigating: {
    icon: Search,
    className: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300',
  },
  resolved: {
    icon: CircleCheck,
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
};

export function SeverityBadge({ severity, className }: { severity: IncidentSeverity; className?: string }) {
  const { icon: Icon, className: tone } = SEVERITY_STYLES[severity];
  return (
    <span className={cn(badgeBase, tone, className)}>
      <Icon className="size-3.5" aria-hidden />
      {SEVERITY_LABELS[severity]}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: IncidentStatus; className?: string }) {
  const { icon: Icon, className: tone } = STATUS_STYLES[status];
  return (
    <span className={cn(badgeBase, tone, className)}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function SeverityIcon({ severity, className }: { severity: IncidentSeverity; className?: string }) {
  const Icon = SEVERITY_STYLES[severity].icon;
  return <Icon className={className} aria-hidden />;
}

export function StatusIcon({ status, className }: { status: IncidentStatus; className?: string }) {
  const Icon = STATUS_STYLES[status].icon;
  return <Icon className={className} aria-hidden />;
}
