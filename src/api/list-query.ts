/**
 * The incident list query: search, filters, sort and pagination.
 *
 * One model, three consumers:
 * - `parseListQuery` is lenient. It turns an untrusted browser URL into a
 *   valid query and silently drops anything it doesn't recognize.
 * - `listIncidentsParamsSchema` is strict. The mock server uses it to reject
 *   invalid input with a 400, like a real API would.
 * - `toListSearchParams` serializes a query for the URL bar or the API.
 */
import { z } from 'zod';
import {
  INCIDENT_FIELD_LIMITS,
  INCIDENT_SEVERITIES,
  INCIDENT_SORT_FIELDS,
  INCIDENT_STATUSES,
  SORT_ORDERS,
  type IncidentSeverity,
  type IncidentSortField,
  type IncidentStatus,
  type SortOrder,
} from '@/domain/incident';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const MAX_PAGE_SIZE = 100;

/** Service slugs are lowercase kebab-case; anything else is not a service. */
const SERVICE_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface IncidentListQuery {
  q: string;
  status: readonly IncidentStatus[];
  severity: readonly IncidentSeverity[];
  service: readonly string[];
  /** Only incidents created at or after this instant (ISO 8601), or '' for no lower bound. */
  createdFrom: string;
  /** Only incidents created before this instant (ISO 8601), or '' for no upper bound. */
  createdTo: string;
  sort: IncidentSortField;
  order: SortOrder;
  page: number;
  pageSize: number;
}

export const DEFAULT_LIST_QUERY: Readonly<IncidentListQuery> = Object.freeze({
  q: '',
  status: [],
  severity: [],
  service: [],
  createdFrom: '',
  createdTo: '',
  sort: 'updatedAt',
  order: 'desc',
  page: 1,
  pageSize: 25,
});

function splitCsv(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Strict (server)
// ---------------------------------------------------------------------------

const csv = z.string().transform(splitCsv);
const instantOrEmpty = z.union([z.iso.datetime(), z.literal('')]);

export const listIncidentsParamsSchema = z.object({
  q: z.string().trim().max(INCIDENT_FIELD_LIMITS.search.max).default(''),
  status: csv.pipe(z.array(z.enum(INCIDENT_STATUSES))).default([]),
  severity: csv.pipe(z.array(z.enum(INCIDENT_SEVERITIES))).default([]),
  service: csv.pipe(z.array(z.string().regex(SERVICE_PATTERN))).default([]),
  createdFrom: instantOrEmpty.default(''),
  createdTo: instantOrEmpty.default(''),
  sort: z.enum(INCIDENT_SORT_FIELDS).default('updatedAt'),
  order: z.enum(SORT_ORDERS).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
});

// ---------------------------------------------------------------------------
// Lenient (browser URL)
// ---------------------------------------------------------------------------

/** Keeps only allowed values, deduplicated and in canonical order. */
function pickAllowed<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  const requested = new Set(splitCsv(raw));
  return allowed.filter((value) => requested.has(value));
}

function oneOf<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((value) => value === raw) ?? fallback;
}

/** An ISO 8601 instant, or '' when the value is missing or isn't one. */
function instant(raw: string | null): string {
  return raw && z.iso.datetime().safeParse(raw).success ? raw : '';
}

function positiveInt(raw: string | null): number | undefined {
  if (!raw || !/^\d{1,6}$/.test(raw)) return undefined;
  const value = Number(raw);
  return value >= 1 ? value : undefined;
}

export function parseListQuery(params: URLSearchParams): IncidentListQuery {
  const pageSize = positiveInt(params.get('pageSize'));
  const services = splitCsv(params.get('service')).filter((s) => SERVICE_PATTERN.test(s));

  return {
    q: (params.get('q') ?? '').trim().slice(0, INCIDENT_FIELD_LIMITS.search.max),
    status: pickAllowed(params.get('status'), INCIDENT_STATUSES),
    severity: pickAllowed(params.get('severity'), INCIDENT_SEVERITIES),
    service: [...new Set(services)].sort(),
    createdFrom: instant(params.get('createdFrom')),
    createdTo: instant(params.get('createdTo')),
    sort: oneOf(params.get('sort'), INCIDENT_SORT_FIELDS, DEFAULT_LIST_QUERY.sort),
    order: oneOf(params.get('order'), SORT_ORDERS, DEFAULT_LIST_QUERY.order),
    page: positiveInt(params.get('page')) ?? DEFAULT_LIST_QUERY.page,
    pageSize: PAGE_SIZE_OPTIONS.find((size) => size === pageSize) ?? DEFAULT_LIST_QUERY.pageSize,
  };
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

/**
 * @param omitDefaults keep shareable URLs short by leaving out default values.
 */
export function toListSearchParams(
  query: IncidentListQuery,
  { omitDefaults = false }: { omitDefaults?: boolean } = {},
): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: keyof IncidentListQuery, value: string | number) => {
    if (omitDefaults && value === DEFAULT_LIST_QUERY[key]) return;
    params.set(key, String(value));
  };

  if (query.q) params.set('q', query.q);
  if (query.status.length) params.set('status', query.status.join(','));
  if (query.severity.length) params.set('severity', query.severity.join(','));
  if (query.service.length) params.set('service', query.service.join(','));
  if (query.createdFrom) params.set('createdFrom', query.createdFrom);
  if (query.createdTo) params.set('createdTo', query.createdTo);
  set('sort', query.sort);
  set('order', query.order);
  set('page', query.page);
  set('pageSize', query.pageSize);
  return params;
}
