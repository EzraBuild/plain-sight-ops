/**
 * The result list: a table from 768px up, stacked cards below. Each row has
 * one link (the title), so there is a single tab stop per incident; clicking
 * anywhere on a row also opens it, and the arrow keys move between rows.
 */
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { memo, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { IncidentListQuery } from '@/api/list-query';
import type { Incident } from '@/api/schemas';
import { focusRing } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import type { IncidentSortField } from '@/domain/incident';
import { cn } from '@/lib/cn';
import { SeverityBadge, StatusBadge } from '../components/badges';
import { AssigneeName, RelativeTime } from '../components/people';
import { SORT_FIELD_LABELS, sortOrderLabel } from '../labels';

/** Up/Down arrows on an incident link move focus to the next or previous incident. */
function moveBetweenRows(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const list = event.currentTarget.closest('tbody, ul');
  if (!list) return;
  const links = Array.from(list.querySelectorAll<HTMLAnchorElement>('a[data-incident-id]'));
  const index = links.indexOf(event.currentTarget);
  event.preventDefault();
  links[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
}

const incidentPath = (id: string, search: string) => ({ pathname: `/incidents/${id}`, search });

function OpenMarker() {
  return (
    <span className="ml-2 inline-block rounded-sm bg-primary px-1.5 py-px align-middle font-mono text-[10px] font-medium tracking-widest text-primary-foreground uppercase">
      Open
    </span>
  );
}

interface ResultsProps {
  incidents: Incident[];
  query: IncidentListQuery;
  /** Id of the incident open in the detail panel, if any. */
  activeId: string | undefined;
  /** Current list search string, carried into links so closing the panel restores the list. */
  linkSearch: string;
  onSort: (field: IncidentSortField) => void;
}

function SortableHeader({
  field,
  query,
  onSort,
  className,
  children,
}: {
  field: IncidentSortField;
  query: IncidentListQuery;
  onSort: (field: IncidentSortField) => void;
  className?: string;
  children: ReactNode;
}) {
  const isActive = query.sort === field;
  const Icon = !isActive ? ArrowUpDown : query.order === 'desc' ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={isActive ? (query.order === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-2.5 text-left', className)}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          '-mx-1 inline-flex items-center gap-1 rounded-sm px-1 font-medium uppercase hover:text-foreground',
          isActive ? 'text-foreground' : 'text-muted-foreground',
          focusRing,
        )}
      >
        {children}
        <Icon className={cn('size-3.5', !isActive && 'text-muted-foreground')} aria-hidden />
      </button>
    </th>
  );
}

const IncidentRow = memo(function IncidentRow({
  incident,
  isActive,
  linkSearch,
}: {
  incident: Incident;
  isActive: boolean;
  linkSearch: string;
}) {
  const navigate = useNavigate();
  const to = incidentPath(incident.id, linkSearch);

  return (
    <tr
      onClick={(event) => {
        // Let the link handle its own clicks, and don't hijack text selection.
        if (event.target instanceof Element && event.target.closest('a')) return;
        if (window.getSelection()?.toString()) return;
        void navigate(to);
      }}
      className={cn('cursor-pointer transition-colors hover:bg-muted', isActive && 'bg-muted')}
    >
      <td className="relative px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
        {isActive && <span className="absolute inset-y-0 left-0 w-0.5 bg-foreground" aria-hidden />}
        {incident.id}
      </td>
      <td className="min-w-64 px-3 py-2.5">
        <Link
          to={to}
          data-incident-id={incident.id}
          aria-current={isActive ? 'true' : undefined}
          onKeyDown={moveBetweenRows}
          className={cn('rounded-sm font-medium text-foreground underline-offset-4 hover:underline', focusRing)}
        >
          {incident.title}
        </Link>
        {isActive && <OpenMarker />}
        <p className="mt-0.5 font-mono text-xs text-muted-foreground lg:hidden">{incident.service}</p>
      </td>
      <td className="px-3 py-2.5">
        <SeverityBadge severity={incident.severity} />
      </td>
      <td className="px-3 py-2.5">
        <StatusBadge status={incident.status} />
      </td>
      <td className="hidden px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground lg:table-cell">
        {incident.service}
      </td>
      <td className="max-w-44 px-3 py-2.5 text-foreground">
        <AssigneeName assignee={incident.assignee} />
      </td>
      <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
        <RelativeTime iso={incident.updatedAt} />
      </td>
    </tr>
  );
});

export function IncidentTable({ incidents, query, activeId, linkSearch, onSort }: ResultsProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y text-sm">
        <caption className="sr-only">
          Incidents sorted by {SORT_FIELD_LABELS[query.sort].toLowerCase()}, {sortOrderLabel(query.sort, query.order)}.
          Use the up and down arrow keys to move between incidents.
        </caption>
        <thead className="font-mono text-[11px] tracking-wider text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium uppercase">
              ID
            </th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium uppercase">
              Title
            </th>
            <SortableHeader field="severity" query={query} onSort={onSort}>
              Severity
            </SortableHeader>
            <th scope="col" className="px-3 py-2.5 text-left font-medium uppercase">
              Status
            </th>
            <th scope="col" className="hidden px-3 py-2.5 text-left font-medium uppercase lg:table-cell">
              Service
            </th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium uppercase">
              Assignee
            </th>
            <SortableHeader field="updatedAt" query={query} onSort={onSort}>
              Last updated
            </SortableHeader>
          </tr>
        </thead>
        <tbody className="divide-y">
          {incidents.map((incident) => (
            <IncidentRow
              key={incident.id}
              incident={incident}
              isActive={incident.id === activeId}
              linkSearch={linkSearch}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function IncidentCards({ incidents, activeId, linkSearch }: Omit<ResultsProps, 'query' | 'onSort'>) {
  return (
    <ul aria-label="Incidents" className="divide-y">
      {incidents.map((incident) => {
        const isActive = incident.id === activeId;
        return (
          <li key={incident.id} className={cn('relative p-4', isActive && 'border-l-2 border-l-foreground bg-muted')}>
            <Link
              to={incidentPath(incident.id, linkSearch)}
              data-incident-id={incident.id}
              aria-current={isActive ? 'true' : undefined}
              onKeyDown={moveBetweenRows}
              className={cn('rounded-sm font-medium text-foreground after:absolute after:inset-0', focusRing)}
            >
              {incident.title}
            </Link>
            {isActive && <OpenMarker />}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{incident.id}</span>
              <SeverityBadge severity={incident.severity} />
              <StatusBadge status={incident.status} />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="font-mono">{incident.service}</span>
              <AssigneeName assignee={incident.assignee} />
              <span>
                Updated <RelativeTime iso={incident.updatedAt} />
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ResultsSkeleton({ rows }: { rows: number }) {
  return (
    <div role="status" className="divide-y">
      <span className="sr-only">Loading incidents</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 flex-1" />
          <Skeleton className="hidden h-5 w-20 sm:block" />
          <Skeleton className="hidden h-5 w-24 sm:block" />
          <Skeleton className="hidden h-3 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}
