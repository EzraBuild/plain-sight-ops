/**
 * Severity and status always pair an icon and a text label with the color,
 * so they never rely on color alone.
 */
import { BellRing, CircleAlert, CircleCheck, Eye, Info, OctagonAlert, Search, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { IncidentSeverity, IncidentStatus } from '@/domain/incident';
import { cn } from '@/lib/cn';
import { SEVERITY_LABELS, STATUS_LABELS } from '../labels';

const badgeBase = 'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset';

const SEVERITY_STYLES: Record<IncidentSeverity, { icon: LucideIcon; className: string }> = {
  critical: { icon: OctagonAlert, className: 'bg-red-50 text-red-800 ring-red-600/30' },
  high: { icon: TriangleAlert, className: 'bg-orange-50 text-orange-800 ring-orange-600/30' },
  medium: { icon: CircleAlert, className: 'bg-amber-50 text-amber-800 ring-amber-600/30' },
  low: { icon: Info, className: 'bg-slate-100 text-slate-700 ring-slate-500/30' },
};

const STATUS_STYLES: Record<IncidentStatus, { icon: LucideIcon; className: string }> = {
  triggered: { icon: BellRing, className: 'bg-rose-50 text-rose-800 ring-rose-600/30' },
  acknowledged: { icon: Eye, className: 'bg-amber-50 text-amber-800 ring-amber-600/30' },
  investigating: { icon: Search, className: 'bg-sky-50 text-sky-800 ring-sky-600/30' },
  resolved: { icon: CircleCheck, className: 'bg-emerald-50 text-emerald-800 ring-emerald-600/30' },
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
