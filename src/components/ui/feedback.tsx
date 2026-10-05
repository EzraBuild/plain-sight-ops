import { LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { CornerMarks, Hatch } from './decor';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-accent', className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cn('size-4 animate-spin text-muted-foreground', className)} />;
}

/** Small uppercase monospace label, used for section headings. */
export function Eyebrow({ as: Tag = 'p', className, children }: { as?: 'p' | 'h2' | 'h3' | 'h4'; className?: string; children: ReactNode }) {
  return (
    <Tag className={cn('font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase', className)}>
      {children}
    </Tag>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: 'neutral' | 'error';
  role?: 'alert' | 'status';
}

export function EmptyState({ icon: Icon, title, children, action, tone = 'neutral', role }: EmptyStateProps) {
  return (
    <div role={role} className="flex flex-col items-center px-6 py-16 text-center">
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-md border bg-muted',
          tone === 'error' ? 'text-error' : 'text-muted-foreground',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <h2 className="mt-4 text-base font-medium tracking-tight text-foreground">{title}</h2>
      {children && <div className="mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Inline notice bar for warnings and errors that sit above content. */
export function Notice({
  tone,
  role,
  decorated = false,
  children,
}: {
  tone: 'info' | 'warning' | 'error';
  role?: 'alert' | 'status';
  /** Corner brackets and a //// hatch fading in from the right, like the overview cards. */
  decorated?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-sm',
        decorated && 'relative isolate',
        tone === 'info' && 'bg-muted text-foreground',
        tone === 'warning' && 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
        tone === 'error' && 'border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200',
      )}
    >
      {decorated && (
        <>
          <Hatch className="-z-10 [mask-image:linear-gradient(to_left,black,transparent_60%)]" />
          <CornerMarks />
        </>
      )}
      {children}
    </div>
  );
}
