import { UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Incident, UserSummary } from '@/api/schemas';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/feedback';
import { Label, Select } from '@/components/ui/form-controls';
import { useUsers } from '@/features/reference-data/queries';
import { usePermissions } from '@/features/session/session';
import { useHotkeys, useSingleKeyShortcuts } from '@/lib/hotkeys';
import { CURRENT_USER } from '@/lib/session';
import { useAssignIncident } from '../api/mutations';
import { AssigneeName } from '../components/people';

/**
 * Picking a person doesn't save on its own: on some platforms the arrow keys
 * change a select's value immediately, so an explicit Save button keeps
 * keyboard users from reassigning by accident.
 */
export function AssigneeControl({ incident }: { incident: Incident }) {
  const users = useUsers();
  const assign = useAssignIncident(incident.id);
  const announce = useAnnounce();
  const permissions = usePermissions();
  const selectRef = useRef<HTMLSelectElement>(null);
  const nameRef = useRef<HTMLParagraphElement>(null);
  const selectId = `assignee-${incident.id}`;

  const currentId = incident.assignee?.id ?? '';
  const [selectedId, setSelectedId] = useState(currentId);

  // Follow changes that come from elsewhere: optimistic updates, rollbacks
  // and teammates' edits arriving in real time.
  const [lastCurrentId, setLastCurrentId] = useState(currentId);
  if (currentId !== lastCurrentId) {
    setLastCurrentId(currentId);
    setSelectedId(currentId);
  }

  const options = users.data ?? (incident.assignee ? [incident.assignee] : []);

  const save = (assignee: UserSummary | null) =>
    assign.mutate(
      { assignee },
      { onSuccess: () => announce(assignee ? `Assigned to ${assignee.name}.` : 'Incident unassigned.') },
    );

  const canTakeIt = permissions.canAssignTo(CURRENT_USER.id) && currentId !== CURRENT_USER.id;
  const shortcutsOn = useSingleKeyShortcuts();
  const canAssignAnyone = permissions.canAssignTo(null);
  useHotkeys({ m: () => save(CURRENT_USER) }, { enabled: canTakeIt && !assign.isPending, scope: canAssignAnyone ? selectRef : nameRef });

  // Without permission to assign anyone, show who has it, plus "Assign to me" if the role can take it.
  if (!canAssignAnyone) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <p ref={nameRef} tabIndex={-1} className="text-sm text-foreground focus:outline-none">
            <AssigneeName assignee={incident.assignee} />
          </p>
          {canTakeIt && (
            <Button
              size="sm"
              variant="secondary"
              aria-keyshortcuts={shortcutsOn ? 'M' : undefined}
              disabled={assign.isPending}
              onClick={() => {
                // The button goes away once assigned; keep focus on the assignee.
                nameRef.current?.focus();
                save(CURRENT_USER);
              }}
            >
              <UserPlus className="size-4" aria-hidden />
              Assign to me
            </Button>
          )}
          {assign.isPending && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              Saving
            </span>
          )}
        </div>
        {permissions.role && (
          <p className="text-xs text-muted-foreground">
            {permissions.canAssignTo(CURRENT_USER.id)
              ? 'Only admins can assign someone else or unassign.'
              : "Your role can't change the assignee."}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        // Save is disabled once the change applies; keep focus on the select.
        selectRef.current?.focus();
        save(options.find((user) => user.id === selectedId) ?? null);
      }}
    >
      <Label htmlFor={selectId} className="sr-only">
        Assignee
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          ref={selectRef}
          id={selectId}
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          className="w-full sm:w-64"
        >
          <option value="">Unassigned</option>
          {options.map((user) => (
            <option key={user.id} value={user.id}>
              {user.id === CURRENT_USER.id ? `${user.name} (you)` : user.name}
            </option>
          ))}
        </Select>
        <Button type="submit" size="sm" disabled={selectedId === currentId || assign.isPending}>
          Save
        </Button>
        {currentId !== CURRENT_USER.id && (
          <Button
            size="sm"
            variant="ghost"
            aria-keyshortcuts={shortcutsOn ? 'M' : undefined}
            disabled={assign.isPending}
            onClick={() => {
              // This button disappears once assigned; keep focus nearby.
              selectRef.current?.focus();
              save(CURRENT_USER);
            }}
          >
            <UserPlus className="size-4" aria-hidden />
            Assign to me
          </Button>
        )}
        {assign.isPending && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            Saving
          </span>
        )}
      </div>
      {users.isError && (
        <p className="text-xs text-error">
          Couldn&apos;t load the list of people.{' '}
          <button type="button" className="underline" onClick={() => void users.refetch()}>
            Try again
          </button>
        </p>
      )}
    </form>
  );
}
