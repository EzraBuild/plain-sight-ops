import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, UserMinus, UserPlus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Incident, UserSummary } from '@/api/schemas';
import { Button, IconButton } from '@/components/ui/button';
import { Spinner } from '@/components/ui/feedback';
import { INCIDENT_STATUSES } from '@/domain/incident';
import { useUsers } from '@/features/reference-data/queries';
import { cn } from '@/lib/cn';
import { CURRENT_USER } from '@/lib/session';
import { planBulkChange, type BulkChange } from '../api/bulk';
import { StatusIcon } from '../components/badges';
import { Avatar } from '../components/people';
import { STATUS_LABELS } from '../labels';

const itemClasses =
  'flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-accent';

function ChangeMenu({
  label,
  disabled,
  children,
}: {
  label: string;
  /** Kept focusable while a change runs, so focus isn't lost; it just won't open. */
  disabled: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu.Root open={open && !disabled} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <Button size="sm" aria-disabled={disabled || undefined} className={cn(disabled && 'opacity-50')}>
          {label}
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={8}
          className="z-50 max-h-80 min-w-56 overflow-y-auto rounded-lg border bg-popover p-1 text-foreground shadow-lg shadow-black/5 motion-safe:animate-fade-in"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A menu item that says how many of the selected incidents the change applies to. */
function ChangeItem({
  icon,
  label,
  count,
  total,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  total: number;
  onSelect: () => void;
}) {
  return (
    <DropdownMenu.Item
      disabled={count === 0}
      onSelect={onSelect}
      aria-label={`${label}, applies to ${count} of ${total}`}
      className={itemClasses}
    >
      {icon}
      <span className="truncate">{label}</span>
      <span className="ml-auto pl-3 font-mono text-xs text-muted-foreground tabular-nums">{count}</span>
    </DropdownMenu.Item>
  );
}

interface BulkActionBarProps {
  /** The selected incidents, as currently cached. */
  incidents: readonly Incident[];
  isRunning: boolean;
  progress: { done: number; total: number };
  onChange: (change: BulkChange) => void;
  onClear: () => void;
}

/** Floats over the bottom of the list while incidents are selected. */
export function BulkActionBar({ incidents, isRunning, progress, onChange, onClear }: BulkActionBarProps) {
  const users = useUsers();
  const total = incidents.length;
  const countFor = (change: BulkChange) => planBulkChange(incidents, change).targets.length;
  const people = (users.data ?? []).filter((user) => user.id !== CURRENT_USER.id);
  const assign = (assignee: UserSummary | null) => onChange({ kind: 'assignee', assignee });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
      <section
        aria-label="Bulk actions"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-lg border bg-popover py-2 pr-2 pl-4 text-foreground shadow-lg shadow-black/10 motion-safe:animate-fade-in"
      >
        <p className="mr-1 inline-flex items-center gap-2 text-sm font-medium tabular-nums">
          {isRunning ? (
            <>
              <Spinner className="size-3.5" />
              Updating {progress.done} of {progress.total}
            </>
          ) : (
            `${total} selected`
          )}
        </p>

        <ChangeMenu label="Set status" disabled={isRunning}>
          <DropdownMenu.Label className="px-2 py-1.5 font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase">
            Move to
          </DropdownMenu.Label>
          {INCIDENT_STATUSES.map((status) => {
            const change: BulkChange = { kind: 'status', status };
            return (
              <ChangeItem
                key={status}
                icon={<StatusIcon status={status} className="size-4 text-muted-foreground" />}
                label={STATUS_LABELS[status]}
                count={countFor(change)}
                total={total}
                onSelect={() => onChange(change)}
              />
            );
          })}
        </ChangeMenu>

        <ChangeMenu label="Assign" disabled={isRunning}>
          <ChangeItem
            icon={<UserPlus className="size-4 text-muted-foreground" aria-hidden />}
            label="Assign to me"
            count={countFor({ kind: 'assignee', assignee: CURRENT_USER })}
            total={total}
            onSelect={() => assign(CURRENT_USER)}
          />
          <ChangeItem
            icon={<UserMinus className="size-4 text-muted-foreground" aria-hidden />}
            label="Unassign"
            count={countFor({ kind: 'assignee', assignee: null })}
            total={total}
            onSelect={() => assign(null)}
          />
          {people.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
          {people.map((user) => (
            <ChangeItem
              key={user.id}
              icon={<Avatar user={user} className="size-5 text-[9px]" />}
              label={user.name}
              count={countFor({ kind: 'assignee', assignee: user })}
              total={total}
              onSelect={() => assign(user)}
            />
          ))}
          {users.isPending && (
            <p className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              Loading people
            </p>
          )}
        </ChangeMenu>

        <IconButton
          label="Clear selection"
          aria-disabled={isRunning || undefined}
          onClick={() => {
            if (!isRunning) onClear();
          }}
          className={cn('size-8', isRunning && 'opacity-50')}
        >
          <X className="size-4" aria-hidden />
        </IconButton>
      </section>
    </div>
  );
}
