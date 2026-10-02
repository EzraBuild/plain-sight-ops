import { CircleAlert, RefreshCw, SearchX, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { getErrorMessage, isApiError } from '@/api/errors';
import type { Incident } from '@/api/schemas';
import { Button, IconButton } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useIncidentDetail } from '../api/queries';
import { SeverityBadge, StatusBadge } from '../components/badges';
import { AssigneeControl } from './assignee-control';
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
  const closeDrawer = useCloseDrawer();
  const detail = useIncidentDetail(incidentId);

  let content: ReactNode;
  if (detail.data) {
    content = (
      <IncidentDetails
        key={detail.data.id}
        incident={detail.data}
        refreshFailed={detail.isError}
        onRetry={() => detail.refetch()}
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
              <Button onClick={() => detail.refetch()}>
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
  } else {
    content = <DrawerLoading incidentId={incidentId} />;
  }

  return (
    <Sheet open onOpenChange={closeDrawer}>
      <SheetContent aria-describedby={undefined}>{content}</SheetContent>
    </Sheet>
  );
}

/** Returns to the list with the same search string the panel was opened from. */
function useCloseDrawer() {
  const navigate = useNavigate();
  const { search } = useLocation();
  return (open: boolean) => {
    if (!open) navigate({ pathname: '/incidents', search });
  };
}

/** Error boundary for the detail route: the list behind the panel keeps working. */
export function IncidentDrawerError() {
  const closeDrawer = useCloseDrawer();
  return (
    <Sheet open onOpenChange={closeDrawer}>
      <SheetContent aria-describedby={undefined}>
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
    <header className="flex items-start gap-3 border-b border-slate-200 px-6 py-4">
      <SheetTitle className="flex-1 text-lg font-semibold text-slate-900">{title}</SheetTitle>
      <CloseButton />
    </header>
  );
}

function DrawerLoading({ incidentId }: { incidentId: string }) {
  return (
    <>
      <header className="flex items-start gap-3 border-b border-slate-200 px-6 py-4">
        <div className="flex-1 space-y-2">
          <SheetTitle className="font-mono text-xs font-normal text-slate-500">Loading {incidentId}</SheetTitle>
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
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}

function DateTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso}>
      {formatDateTime(iso)} <span className="text-slate-500">({formatRelativeTime(iso)})</span>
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
  return (
    <>
      <title>{`${incident.id}: ${incident.title} | AtlasOps`}</title>
      <header className="flex items-start gap-3 border-b border-slate-200 px-6 py-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-slate-500">{incident.id}</p>
          <SheetTitle className="mt-1 text-lg leading-snug font-semibold break-words text-slate-900">
            {incident.title}
          </SheetTitle>
          <div className="mt-2 flex flex-wrap gap-2">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
          </div>
        </div>
        <CloseButton />
      </header>

      <div className="flex-1 space-y-7 overflow-y-auto px-6 py-5">
        {refreshFailed && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Couldn&apos;t refresh this incident. Some details may be out of date.
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}

        <Section title="Status">
          <StatusControl incident={incident} />
        </Section>

        <Section title="Assignee">
          <AssigneeControl incident={incident} />
        </Section>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500">Service</dt>
            <dd className="mt-1 font-mono text-slate-900">{incident.service}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Created</dt>
            <dd className="mt-1 text-slate-900">
              <DateTime iso={incident.createdAt} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Last updated</dt>
            <dd className="mt-1 text-slate-900">
              <DateTime iso={incident.updatedAt} />
            </dd>
          </div>
        </dl>

        <Section title="Description">
          <p className="text-sm break-words whitespace-pre-wrap text-slate-800">{incident.description}</p>
        </Section>

        <Section title="Timeline">
          <NoteForm incidentId={incident.id} />
          <Timeline incident={incident} />
        </Section>
      </div>
    </>
  );
}
