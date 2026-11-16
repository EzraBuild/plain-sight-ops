import { CircleAlert, RefreshCw, SearchX, WifiOff, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { getErrorMessage, isApiError } from '@/api/errors';
import type { Incident } from '@/api/schemas';
import { Button, IconButton } from '@/components/ui/button';
import { EmptyState, Eyebrow, Notice, Skeleton } from '@/components/ui/feedback';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { usePermissions } from '@/features/session/session';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useIncidentDetail } from '../api/queries';
import { SeverityBadge, StatusBadge } from '../components/badges';
import { AssigneeControl } from './assignee-control';
import { LifecycleBar } from './lifecycle-bar';
import { NoteForm } from './note-form';
import { StatusControl } from './status-control';
import { Timeline } from './timeline';

/**
 * Opened by the /incidents/:incidentId route on top of the list. Closing it
 * navigates back to the list with the same search string, so filters, sort,
 * page and scroll position are all kept.
 */
export function IncidentDrawer() {
  const { incidentId = '' } = useParams();
  const detail = useIncidentDetail(incidentId);

  let content: ReactNode;
  if (detail.data) {
    content = (
      <IncidentDetails
        key={detail.data.id}
        incident={detail.data}
        refreshFailed={detail.isError}
        onRetry={() => void detail.refetch()}
      />
    );
  } else if (detail.isError) {
    const notFound = isApiError(detail.error) && detail.error.isNotFound;
    content = (
      <>
        <DrawerHeader title={notFound ? 'Incident not found' : "Couldn't load this incident"} />
        <EmptyState
          icon={notFound ? SearchX : CircleAlert}
          tone={notFound ? 'neutral' : 'error'}
          title={notFound ? `${incidentId} doesn't exist` : 'Something went wrong'}
          action={
            notFound ? (
              <SheetClose asChild>
                <Button>Back to incidents</Button>
              </SheetClose>
            ) : (
              <Button onClick={() => void detail.refetch()}>
                <RefreshCw className="size-4" aria-hidden />
                Try again
              </Button>
            )
          }
        >
          {notFound ? 'It may have been removed, or the link is wrong.' : getErrorMessage(detail.error)}
        </EmptyState>
      </>
    );
  } else if (detail.fetchStatus === 'paused') {
    content = (
      <>
        <DrawerHeader title="You're offline" />
        <EmptyState icon={WifiOff} title={`${incidentId} hasn't loaded yet`}>
          It will load as soon as the connection is back.
        </EmptyState>
      </>
    );
  } else {
    content = <DrawerLoading incidentId={incidentId} />;
  }

  return <DrawerShell incidentId={incidentId}>{content}</DrawerShell>;
}

/** Error boundary for the detail route: the list behind the panel keeps working. */
export function IncidentDrawerError() {
  const { incidentId = '' } = useParams();
  return (
    <DrawerShell incidentId={incidentId}>
      <DrawerHeader title="Couldn't show this incident" />
      <EmptyState
        role="alert"
        tone="error"
        icon={CircleAlert}
        title="Something went wrong"
        action={
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" aria-hidden />
            Reload page
          </Button>
        }
      >
        An unexpected problem stopped this incident from showing. The list behind this panel still works.
      </EmptyState>
    </DrawerShell>
  );
}

/**
 * Closing navigates back to the list with the search string the panel was
 * opened from. The panel is opened by a route rather than a Dialog.Trigger,
 * so Radix has nothing to return focus to: remember what had focus when the
 * panel opened and go back there, falling back to the incident's row.
 */
function DrawerShell({ incidentId, children }: { incidentId: string; children: ReactNode }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  // Read during the first render, before the panel moves focus into itself.
  const [opener] = useState(() => document.activeElement);

  const returnFocus = (event: Event) => {
    event.preventDefault();
    const rowLink = Array.from(document.querySelectorAll<HTMLElement>('a[data-incident-id]')).find(
      (link) => link.dataset.incidentId === incidentId,
    );
    const target = opener instanceof HTMLElement && opener !== document.body && opener.isConnected ? opener : rowLink;
    (target ?? document.getElementById('main-content'))?.focus();
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) void navigate({ pathname: '/incidents', search });
      }}
    >
      <SheetContent aria-describedby={undefined} onCloseAutoFocus={returnFocus}>
        {children}
      </SheetContent>
    </Sheet>
  );
}

function CloseButton() {
  return (
    <SheetClose asChild>
      <IconButton label="Close incident details" className="-mt-1 -mr-2">
        <X className="size-5" aria-hidden />
      </IconButton>
    </SheetClose>
  );
}

function DrawerHeader({ title }: { title: string }) {
  return (
    <header className="flex items-start gap-3 border-b px-6 py-4">
      <SheetTitle className="flex-1 text-lg font-medium text-foreground">{title}</SheetTitle>
      <CloseButton />
    </header>
  );
}

function DrawerLoading({ incidentId }: { incidentId: string }) {
  return (
    <>
      <header className="flex items-start gap-3 border-b px-6 py-4">
        <div className="flex-1 space-y-2">
          <SheetTitle className="font-mono text-xs font-normal text-muted-foreground">Loading {incidentId}</SheetTitle>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-40" />
        </div>
        <CloseButton />
      </header>
      <div className="space-y-4 px-6 py-5">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-dashed pt-6 first:border-t-0 first:pt-0">
      <Eyebrow as="h3">{title}</Eyebrow>
      {children}
    </section>
  );
}

function DateTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso}>
      {formatDateTime(iso)}
      <span className="block text-xs text-muted-foreground">{formatRelativeTime(iso)}</span>
    </time>
  );
}

function IncidentDetails({
  incident,
  refreshFailed,
  onRetry,
}: {
  incident: Incident;
  refreshFailed: boolean;
  onRetry: () => void;
}) {
  const permissions = usePermissions();
  return (
    <>
      <title>{`${incident.id}: ${incident.title} | Plain Sight Ops`}</title>
      <header className="flex items-start gap-3 border-b px-6 py-4">
        <div className="min-w-0 flex-1">
          <Eyebrow>{incident.id}</Eyebrow>
          <SheetTitle className="mt-1 text-lg leading-snug font-medium break-words text-foreground">
            {incident.title}
          </SheetTitle>
          <div className="mt-2 flex flex-wrap gap-2">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
          </div>
        </div>
        <CloseButton />
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
        {refreshFailed && (
          <Notice tone="warning" role="alert">
            Couldn&apos;t refresh this incident. Some details may be out of date.
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
          </Notice>
        )}

        <Section title="Status">
          <StatusControl incident={incident} />
          <LifecycleBar incident={incident} />
        </Section>

        <Section title="Assignee">
          <AssigneeControl incident={incident} />
        </Section>

        <dl className="grid grid-cols-1 gap-4 border-t border-dashed pt-6 text-sm sm:grid-cols-3">
          <div>
            <dt className="font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase">Service</dt>
            <dd className="mt-1 font-mono text-foreground">{incident.service}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase">Created</dt>
            <dd className="mt-1 text-foreground">
              <DateTime iso={incident.createdAt} />
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-medium tracking-widest text-muted-foreground uppercase">Last updated</dt>
            <dd className="mt-1 text-foreground">
              <DateTime iso={incident.updatedAt} />
            </dd>
          </div>
        </dl>

        <Section title="Description">
          <p className="text-sm break-words whitespace-pre-wrap text-foreground">{incident.description}</p>
        </Section>

        <Section title="Timeline">
          {permissions.canAddNote && <NoteForm incidentId={incident.id} />}
          {permissions.role && !permissions.canAddNote && (
            <p className="text-xs text-muted-foreground">Your role can read notes but not add them.</p>
          )}
          <Timeline incident={incident} />
        </Section>
      </div>
    </>
  );
}
