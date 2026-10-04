/**
 * The result list: a table from 768px up, stacked cards below. Each row has
 * a link (the title) and a checkbox for bulk changes. Clicking anywhere else
 * on a row also opens it, the arrow keys move between rows and X selects the
 * focused one.
 */
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { memo, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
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

/** Up/Down arrows on an incident link move to the next or previous incident; X selects it. */
function onIncidentKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
  if ((event.key === 'x' || event.key === 'X') && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    event.currentTarget.closest('tr, li')?.querySelector<HTMLInputElement>('input[data-select-incident]')?.click();
    return;
  }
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

/** A checkbox whose label is only for screen readers; the row itself says which incident it is. */
function SelectCheckbox({
  label,
  checked,
  indeterminate = false,
  onChange,
  className,
  ...data
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  'data-select-incident'?: string;
  'data-select-all'?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  // `indeterminate` is a DOM property with no HTML attribute.
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label className={cn('flex cursor-pointer items-center', className)}>
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className={cn('size-4 cursor-pointer accent-primary', focusRing)}
        {...data}
      />
      <span className="sr-only">{label}</span>
    </label>
  );
}

export interface SelectionProps {
  /** Whether incidents can be selected at all; only roles allowed bulk changes get checkboxes. */
  selectable: boolean;
  /** Ids of the selected incidents on this page. */
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
}

interface ResultsProps extends SelectionProps {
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
  selectable,
  isSelected,
  onToggle,
  linkSearch,
}: {
  incident: Incident;
  isActive: boolean;
  selectable: boolean;
  isSelected: boolean;
  onToggle: (id: string) => void;
  linkSearch: string;
}) {
  const navigate = useNavigate();
  const to = incidentPath(incident.id, linkSearch);

  return (
    <tr
      onClick={(event) => {
        // Let the link and checkbox handle their own clicks, and don't hijack text selection.
        if (event.target instanceof Element && event.target.closest('a, label, input')) return;
        if (window.getSelection()?.toString()) return;
        void navigate(to);
      }}
      className={cn('cursor-pointer transition-colors hover:bg-muted', (isActive || isSelected) && 'bg-muted')}
    >
      {selectable && (
        <td className="relative w-10 p-0">
          {isActive && <span className="absolute inset-y-0 left-0 w-0.5 bg-foreground" aria-hidden />}
          <SelectCheckbox
            label={`Select ${incident.id}`}
            checked={isSelected}
            onChange={() => onToggle(incident.id)}
            className="h-full py-3 pr-1 pl-3.5"
            data-select-incident=""
          />
        </td>
      )}
      <td className="relative px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
        {isActive && !selectable && <span className="absolute inset-y-0 left-0 w-0.5 bg-foreground" aria-hidden />}
        {incident.id}
      </td>
      <td className="min-w-64 px-3 py-2.5">
        <Link
          to={to}
          data-incident-id={incident.id}
          aria-current={isActive ? 'true' : undefined}
          onKeyDown={onIncidentKeyDown}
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

export function IncidentTable({
  incidents,
  query,
  activeId,
  linkSearch,
  onSort,
  selectable,
  selected,
  onToggle,
  onToggleAll,
}: ResultsProps) {
  const selectedCount = incidents.filter((incident) => selected.has(incident.id)).length;
  const allSelected = incidents.length > 0 && selectedCount === incidents.length;

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y text-sm">
        <caption className="sr-only">
          Incidents sorted by {SORT_FIELD_LABELS[query.sort].toLowerCase()}, {sortOrderLabel(query.sort, query.order)}.
          Use the up and down arrow keys to move between incidents{selectable ? ', and X to select one' : ''}.
        </caption>
        <thead className="font-mono text-[11px] tracking-wider text-muted-foreground">
          <tr>
            {selectable && (
              <th scope="col" className="w-10 p-0 text-left">
                <SelectCheckbox
                  label="Select all incidents on this page"
                  checked={allSelected}
                  indeterminate={selectedCount > 0 && !allSelected}
                  onChange={onToggleAll}
                  className="py-2.5 pr-1 pl-3.5"
                  data-select-all=""
                />
              </th>
            )}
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
              selectable={selectable}
              isSelected={selected.has(incident.id)}
              onToggle={onToggle}
              linkSearch={linkSearch}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function IncidentCards({
  incidents,
  activeId,
  linkSearch,
  selectable,
  selected,
  onToggle,
}: Omit<ResultsProps, 'query' | 'onSort' | 'onToggleAll'>) {
  return (
    <ul aria-label="Incidents" className="divide-y">
      {incidents.map((incident) => {
        const isActive = incident.id === activeId;
        const isSelected = selected.has(incident.id);
        return (
          <li
            key={incident.id}
            className={cn(
              'relative flex gap-3 p-4',
              (isActive || isSelected) && 'bg-muted',
              isActive && 'border-l-2 border-l-foreground',
            )}
          >
            {/* Above the link's full-card click area, so it can be pressed on its own. */}
            {selectable && (
              <SelectCheckbox
                label={`Select ${incident.id}`}
                checked={isSelected}
                onChange={() => onToggle(incident.id)}
                className="relative z-10 -m-2 self-start p-2"
                data-select-incident=""
              />
            )}
            <div className="min-w-0 flex-1">
              <Link
                to={incidentPath(incident.id, linkSearch)}
                data-incident-id={incident.id}
                aria-current={isActive ? 'true' : undefined}
                onKeyDown={onIncidentKeyDown}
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
