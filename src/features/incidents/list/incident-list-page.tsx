import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, Plus, RefreshCw, SearchX, WifiOff } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router';
import { getErrorMessage } from '@/api/errors';
import type { Incident, IncidentEvent } from '@/api/schemas';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState, Notice, Spinner } from '@/components/ui/feedback';
import { Label, Select } from '@/components/ui/form-controls';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_SORT_FIELDS,
  INCIDENT_STATUSES,
  SORT_ORDERS,
  type IncidentSortField,
} from '@/domain/incident';
import { useServices } from '@/features/reference-data/queries';
import { usePermissions } from '@/features/session/session';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { useMediaQuery } from '@/lib/hooks';
import { useHotkeys, useSingleKeyShortcuts } from '@/lib/hotkeys';
import { CURRENT_USER } from '@/lib/session';
import { planBulkChange, useBulkChange, type BulkChange } from '../api/bulk';
import { getCachedIncident } from '../api/cache';
import { useIncidents } from '../api/queries';
import { loadIncidentDrawer } from '../detail/load-drawer';
import { SeverityIcon, StatusIcon } from '../components/badges';
import { SEVERITY_LABELS, SORT_FIELD_LABELS, sortOrderLabel, STATUS_LABELS } from '../labels';
import { useLiveUpdates } from '../live-updates';
import { ActiveFilters } from './active-filters';
import { BulkActionBar } from './bulk-action-bar';
import { reportBulkOutcome } from './bulk-outcome';
import { FilterMenu, type FilterOption } from './filter-menu';
import { IncidentCards, IncidentTable, ResultsSkeleton } from './incident-results';
import { IncidentOverview } from './overview';
import { Pagination } from './pagination';
import { SearchField } from './search-field';
import { toViewQuery } from './saved-views';
import { CLEARED_FILTERS, hasActiveFilters, useListQuery } from './use-list-query';
import { useSelection } from './use-selection';
import { ViewsMenu } from './views-menu';

const STATUS_OPTIONS: FilterOption<(typeof INCIDENT_STATUSES)[number]>[] = INCIDENT_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
  icon: <StatusIcon status={status} className="size-4 text-muted-foreground" />,
}));

const SEVERITY_OPTIONS: FilterOption<(typeof INCIDENT_SEVERITIES)[number]>[] = INCIDENT_SEVERITIES.map((severity) => ({
  value: severity,
  label: SEVERITY_LABELS[severity],
  icon: <SeverityIcon severity={severity} className="size-4 text-muted-foreground" />,
}));

const SORT_OPTIONS = INCIDENT_SORT_FIELDS.flatMap((sort) =>
  [...SORT_ORDERS].reverse().map((order) => ({
    value: `${sort}:${order}`,
    sort,
    order,
    label: `${SORT_FIELD_LABELS[sort]}, ${sortOrderLabel(sort, order)}`,
  })),
);

/**
 * Counts changes made by other people that the visible page doesn't show yet:
 * new incidents, and updates to incidents on other pages. Changes to visible
 * rows are already patched into the table by the real-time cache sync.
 */
function useMissedUpdates(visibleIds: ReadonlySet<string>, resetKey: string) {
  const { subscribe } = useLiveUpdates();
  const [missed, setMissed] = useState(0);

  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setMissed(0);
  }

  const onEvent = useEffectEvent((event: IncidentEvent) => {
    if (event.actor.id === CURRENT_USER.id) return;
    if (event.type === 'incident.created' || !visibleIds.has(event.incident.id)) setMissed((count) => count + 1);
  });
  useEffect(() => subscribe(onEvent), [subscribe]);

  return { missed, reset: () => setMissed(0) };
}

export function IncidentListPage() {
  const { query, updateQuery } = useListQuery();
  const { search } = useLocation();
  const activeId = useMatch('/incidents/:incidentId')?.params.incidentId;
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const services = useServices();
  const incidents = useIncidents(query);
  const { data, error, isPending, isError, isFetching, isPlaceholderData, fetchStatus, refetch } = incidents;

  const visibleIds = useMemo(() => new Set(data?.items.map((incident) => incident.id)), [data]);
  const missedUpdates = useMissedUpdates(visibleIds, search);

  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const pageIds = useMemo(() => data?.items.map((incident) => incident.id) ?? [], [data]);
  const selection = useSelection(pageIds, search);
  const selectedIncidents = useMemo(
    () => data?.items.filter((incident) => selection.selected.has(incident.id)) ?? [],
    [data, selection.selected],
  );
  const bulk = useBulkChange();
  const showBulkBar = (permissions.canBulkChange && selectedIncidents.length > 0) || bulk.isRunning;

  const runBulkChange = async (change: BulkChange, incidents: readonly Incident[]) => {
    const { targets, skipped } = planBulkChange(incidents, change);
    if (!targets.length) return;
    const outcome = await bulk.run({ ids: targets.map((incident) => incident.id), change });
    // Keep what failed selected, so it's easy to see and to try again.
    selection.replace(outcome.failed.map(({ id }) => id));
    reportBulkOutcome(change, outcome, skipped.length, () => {
      // Retry against the latest data: the batch refetched when it finished.
      const latest = outcome.failed.map(({ id }) => getCachedIncident(queryClient, id));
      void runBulkChange(change, latest.filter((incident) => incident !== undefined));
    });
  };

  // J and K move between incidents like the arrow keys, from anywhere on the page.
  const moveFocus = (step: 1 | -1) => {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('main a[data-incident-id]'));
    const index = links.findIndex((link) => link === document.activeElement);
    const next = index === -1 ? (step === 1 ? 0 : links.length - 1) : index + step;
    links[Math.min(Math.max(next, 0), links.length - 1)]?.focus();
  };
  useHotkeys({ j: () => moveFocus(1), k: () => moveFocus(-1) }, { enabled: !activeId });
  const shortcutsOn = useSingleKeyShortcuts();

  // When the bar goes away (selection cleared or the change finished), focus
  // would fall back to the page. Put it on the first checkbox instead.
  const bulkBarWasShown = useRef(false);
  useLayoutEffect(() => {
    if (bulkBarWasShown.current && !showBulkBar && document.activeElement === document.body) {
      document.querySelector<HTMLElement>('[data-select-all], [data-select-incident]')?.focus();
    }
    bulkBarWasShown.current = showBulkBar;
  }, [showBulkBar]);

  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(() => void loadIncidentDrawer());
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(() => void loadIncidentDrawer(), 1000);
    return () => clearTimeout(id);
  }, []);

  // A shared or stale URL can point past the last page; jump to the last real one.
  useEffect(() => {
    if (!data || isPlaceholderData) return;
    const lastPage = Math.max(data.totalPages, 1);
    if (query.page > lastPage) updateQuery({ page: lastPage }, { replace: true });
  }, [data, isPlaceholderData, query.page, updateQuery]);

  const serviceOptions = useMemo(
    () => (services.data ?? []).map((service) => ({ value: service, label: service })),
    [services.data],
  );

  const onSort = (field: IncidentSortField) =>
    updateQuery(
      query.sort === field ? { order: query.order === 'desc' ? 'asc' : 'desc' } : { sort: field, order: 'desc' },
    );

  const filtered = hasActiveFilters(query);

  let results;
  if (isPending && fetchStatus === 'paused') {
    results = (
      <EmptyState icon={WifiOff} title="You're offline">
        This page hasn&apos;t loaded yet. It will load as soon as the connection is back.
      </EmptyState>
    );
  } else if (isPending) {
    results = <ResultsSkeleton rows={Math.min(query.pageSize, 10)} />;
  } else if (isError && !data) {
    results = (
      <EmptyState
        role="alert"
        tone="error"
        icon={CircleAlert}
        title="Couldn't load incidents"
        action={
          <Button onClick={() => void refetch()}>
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </Button>
        }
      >
        {getErrorMessage(error)}
      </EmptyState>
    );
  } else if (data.items.length === 0) {
    results = filtered ? (
      <EmptyState
        icon={SearchX}
        title="No incidents match your filters"
        action={<Button onClick={() => updateQuery(CLEARED_FILTERS)}>Clear filters</Button>}
      >
        Try a different search term or remove some filters.
      </EmptyState>
    ) : (
      <EmptyState icon={CircleCheck} title="No incidents">
        Nothing has been reported. Create an incident when something needs attention.
      </EmptyState>
    );
  } else {
    const props = {
      incidents: data.items,
      activeId,
      linkSearch: search,
      selectable: permissions.canBulkChange,
      selected: selection.selected,
      onToggle: selection.toggle,
    };
    results = isDesktop ? (
      <IncidentTable {...props} query={query} onSort={onSort} onToggleAll={selection.toggleAll} />
    ) : (
      <IncidentCards {...props} />
    );
  }

  return (
    <>
      {!activeId && <title>Incidents | Plain Sight Ops</title>}
      <div className={cn('space-y-4', showBulkBar && 'pb-20')}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium tracking-tight text-foreground">Incidents</h1>
            <div className="mt-1 flex items-center gap-3 font-mono text-xs text-muted-foreground">
              <p role="status">
                {data && `${formatNumber(data.total)} ${data.total === 1 ? 'incident' : 'incidents'}`}
              </p>
              {isFetching && !isPending && (
                <span className="inline-flex items-center gap-1.5">
                  <Spinner className="size-3.5" />
                  Updating
                </span>
              )}
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <ViewsMenu query={toViewQuery(query)} onApply={(view) => updateQuery(view)} />
            {permissions.canCreate && (
              <Link
                to={{ pathname: '/incidents/new', search }}
                aria-keyshortcuts={shortcutsOn ? 'C' : undefined}
                className={buttonClasses({ variant: 'primary' })}
              >
                <Plus className="size-4" aria-hidden />
                New incident
              </Link>
            )}
          </div>
        </div>

        <IncidentOverview query={query} onChange={updateQuery} />

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchField value={query.q} onSearch={(q) => updateQuery({ q }, { replace: true })} />
          <div className="flex flex-wrap items-center gap-2">
            <FilterMenu
              label="Status"
              options={STATUS_OPTIONS}
              selected={query.status}
              onChange={(status) => updateQuery({ status })}
            />
            <FilterMenu
              label="Severity"
              options={SEVERITY_OPTIONS}
              selected={query.severity}
              onChange={(severity) => updateQuery({ severity })}
            />
            <FilterMenu
              label="Service"
              options={serviceOptions}
              selected={query.service}
              onChange={(service) => updateQuery({ service })}
              disabled={!services.data}
            />
            <div className="flex items-center gap-2 lg:ml-2">
              <Label htmlFor="sort" className="font-normal whitespace-nowrap text-muted-foreground">
                Sort by
              </Label>
              <Select
                id="sort"
                value={`${query.sort}:${query.order}`}
                onChange={(event) => {
                  const option = SORT_OPTIONS.find((candidate) => candidate.value === event.target.value);
                  if (option) updateQuery({ sort: option.sort, order: option.order });
                }}
                className="w-auto"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        <ActiveFilters query={query} onChange={updateQuery} />

        {permissions.role === 'viewer' && (
          <Notice tone="info">
            <p>You have view-only access: you can look at every incident, but not change them.</p>
          </Notice>
        )}

        {missedUpdates.missed > 0 && (
          <Notice tone="info" decorated>
            <p>
              {missedUpdates.missed === 1
                ? "Your team made 1 change that this list doesn't show yet."
                : `Your team made ${missedUpdates.missed} changes that this list doesn't show yet.`}
            </p>
            <Button
              size="sm"
              onClick={() => {
                missedUpdates.reset();
                void refetch();
              }}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Refresh list
            </Button>
          </Notice>
        )}

        {isPlaceholderData && fetchStatus === 'paused' && (
          <Notice tone="warning">
            <p>You&apos;re offline, so this is still the previous page. The new one will load when the connection is back.</p>
          </Notice>
        )}

        {isError && data && (
          <Notice tone="warning" role="alert">
            <p>Couldn&apos;t refresh the list. Showing the last results that loaded.</p>
            <Button size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </Notice>
        )}

        <section
          aria-label="Search results"
          aria-busy={isFetching}
          className={cn(
            'overflow-hidden rounded-lg border bg-card transition-opacity',
            isPlaceholderData && 'opacity-60',
          )}
        >
          {results}
          {data && data.total > 0 && (
            <Pagination
              page={query.page}
              pageSize={query.pageSize}
              total={data.total}
              totalPages={data.totalPages}
              onChange={updateQuery}
            />
          )}
        </section>
      </div>
      {showBulkBar && (
        <BulkActionBar
          incidents={selectedIncidents}
          isRunning={bulk.isRunning}
          progress={bulk.progress}
          onChange={(change) => void runBulkChange(change, selectedIncidents)}
          onClear={() => selection.replace([])}
        />
      )}
      <Outlet />
    </>
  );
}
