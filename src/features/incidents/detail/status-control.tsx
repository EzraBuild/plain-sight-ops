import { Check } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { Incident } from '@/api/schemas';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/feedback';
import { INCIDENT_STATUSES, STATUS_TRANSITIONS, type IncidentStatus } from '@/domain/incident';
import { usePermissions } from '@/features/session/session';
import { cn } from '@/lib/cn';
import { useHotkeys, useSingleKeyShortcuts } from '@/lib/hotkeys';
import { useUpdateIncidentStatus } from '../api/mutations';
import { STATUS_LABELS, transitionHotkey, transitionLabel } from '../labels';

export function StatusControl({ incident }: { incident: Incident }) {
  const updateStatus = useUpdateIncidentStatus(incident.id);
  const permissions = usePermissions();
  const announce = useAnnounce();
  const groupRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const shortcutsOn = useSingleKeyShortcuts();
  const restoreFocus = useRef(false);

  // The clicked button disappears when the status changes (and again if the
  // change is rolled back). Keep keyboard focus inside the control.
  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || groupRef.current?.contains(active)) {
      groupRef.current?.querySelector('button')?.focus();
    }
  }, [incident.status]);

  const change = (status: IncidentStatus) => {
    if (updateStatus.isPending) return;
    restoreFocus.current = true;
    updateStatus.mutate(
      { status },
      {
        onSuccess: () => announce(`Status changed to ${STATUS_LABELS[status]}.`),
        onError: () => {
          restoreFocus.current = true;
        },
      },
    );
  };

  const currentStep = INCIDENT_STATUSES.indexOf(incident.status);
  const canChange = permissions.canChangeStatusFrom(incident.status);
  const transitions = canChange ? STATUS_TRANSITIONS[incident.status] : [];
  useHotkeys(
    Object.fromEntries(transitions.map((status) => [transitionHotkey(incident.status, status), () => change(status)])),
    { scope: rootRef },
  );

  const notAllowed = permissions.canChangeStatus
    ? 'Only admins can reopen a resolved incident.'
    : "Your role can't change the status.";

  return (
    <div ref={rootRef} className="space-y-4">
      <ol aria-label="Status progress" className="grid grid-cols-4 gap-2">
        {INCIDENT_STATUSES.map((status, index) => {
          const isCurrent = index === currentStep;
          const isDone = index < currentStep;
          return (
            <li key={status} aria-current={isCurrent ? 'step' : undefined} className="flex flex-col gap-1.5">
              <span aria-hidden className={cn('h-1 rounded-sm', index <= currentStep ? 'bg-foreground' : 'bg-border')} />
              <span
                className={cn(
                  'flex items-center gap-1 text-xs',
                  isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                {isDone && <Check className="size-3.5 shrink-0 text-foreground" aria-hidden />}
                {STATUS_LABELS[status]}
                {isDone && <span className="sr-only">(done)</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {!canChange && permissions.role && <p className="text-xs text-muted-foreground">{notAllowed}</p>}
      {canChange && (
        <div ref={groupRef} role="group" aria-label="Change status" className="flex flex-wrap items-center gap-2">
          {transitions.map((status, index) => (
            <Button
              key={status}
              aria-keyshortcuts={shortcutsOn ? transitionHotkey(incident.status, status).toUpperCase() : undefined}
              size="sm"
              variant={index === 0 ? 'primary' : 'secondary'}
              // aria-disabled rather than disabled: a disabled button can't hold focus.
              aria-disabled={updateStatus.isPending || undefined}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
              onClick={() => change(status)}
            >
              {transitionLabel(incident.status, status)}
            </Button>
          ))}
          {updateStatus.isPending && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              Saving
            </span>
          )}
        </div>
      )}
    </div>
  );
}
