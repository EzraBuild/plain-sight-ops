import type { UserSummary } from '@/api/schemas';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime, initials } from '@/lib/format';

export function Avatar({ user, className }: { user: UserSummary; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-full border bg-muted font-mono text-[10px] font-medium text-foreground',
        className,
      )}
    >
      {initials(user.name)}
    </span>
  );
}

export function AssigneeName({ assignee }: { assignee: UserSummary | null }) {
  if (!assignee) return <span className="text-muted-foreground italic">Unassigned</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar user={assignee} />
      <span className="truncate">{assignee.name}</span>
    </span>
  );
}

/** Relative time with the exact timestamp available as a tooltip and to assistive tech via `dateTime`. */
export function RelativeTime({ iso, className }: { iso: string; className?: string }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)} className={className}>
      {formatRelativeTime(iso)}
    </time>
  );
}
