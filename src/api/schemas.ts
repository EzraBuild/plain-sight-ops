/**
 * The HTTP contract (see docs/API.md), expressed as Zod schemas.
 *
 * Schemas are the single source of truth: TypeScript types are inferred from
 * them, the API client uses them to validate responses at the trust boundary,
 * and the mock server uses the request schemas to validate payloads exactly as
 * a real backend would.
 */
import { z } from 'zod';
import {
  INCIDENT_FIELD_LIMITS,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '@/domain/incident';
import { ROLES } from '@/domain/permissions';

const isoDateTime = z.iso.datetime();

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export const incidentStatusSchema = z.enum(INCIDENT_STATUSES, { error: 'Select a status.' });
export const incidentSeveritySchema = z.enum(INCIDENT_SEVERITIES, { error: 'Select a severity.' });

export const userSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().optional(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const incidentNoteSchema = z.object({
  id: z.string(),
  incidentId: z.string(),
  author: userSummarySchema,
  message: z.string(),
  createdAt: isoDateTime,
});
export type IncidentNote = z.infer<typeof incidentNoteSchema>;

const activityBase = {
  id: z.string(),
  incidentId: z.string(),
  actor: userSummarySchema,
  createdAt: isoDateTime,
};

/**
 * System-generated audit trail (extension to the base model). Notes are kept
 * separate because they are user content; the UI merges both into a timeline.
 */
export const incidentActivitySchema = z.discriminatedUnion('type', [
  z.object({ ...activityBase, type: z.literal('created') }),
  z.object({
    ...activityBase,
    type: z.literal('status_changed'),
    from: incidentStatusSchema,
    to: incidentStatusSchema,
  }),
  z.object({
    ...activityBase,
    type: z.literal('assignee_changed'),
    from: userSummarySchema.nullable(),
    to: userSummarySchema.nullable(),
  }),
]);
export type IncidentActivity = z.infer<typeof incidentActivitySchema>;

export const incidentSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  status: incidentStatusSchema,
  severity: incidentSeveritySchema,
  service: z.string(),
  assignee: userSummarySchema.nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  /**
   * Optimistic-concurrency token (extension). Bumped by status/assignee
   * changes; notes are append-only and deliberately do not bump it.
   */
  version: z.number().int().positive(),
  notes: z.array(incidentNoteSchema),
  activity: z.array(incidentActivitySchema),
});
export type Incident = z.infer<typeof incidentSchema>;

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

const { title, description, note } = INCIDENT_FIELD_LIMITS;

export const createIncidentRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(title.min, `Title must contain at least ${title.min} characters.`)
    .max(title.max, `Title must contain at most ${title.max} characters.`),
  description: z
    .string()
    .trim()
    .min(description.min, `Description must contain at least ${description.min} characters.`)
    .max(description.max, `Description must contain at most ${description.max} characters.`),
  status: incidentStatusSchema,
  severity: incidentSeveritySchema,
  service: z.string().min(1, 'Select a service.'),
  assigneeId: z.string().min(1).nullable().optional(),
});
export type CreateIncidentRequest = z.infer<typeof createIncidentRequestSchema>;

export const updateStatusRequestSchema = z.object({
  status: incidentStatusSchema,
  version: z.number().int().positive().optional(),
});
export type UpdateStatusRequest = z.infer<typeof updateStatusRequestSchema>;

export const assignIncidentRequestSchema = z.object({
  assigneeId: z.string().min(1).nullable(),
  version: z.number().int().positive().optional(),
});
export type AssignIncidentRequest = z.infer<typeof assignIncidentRequestSchema>;

export const addNoteRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Note cannot be empty.')
    .max(note.max, `Note must contain at most ${note.max} characters.`),
});
export type AddNoteRequest = z.infer<typeof addNoteRequestSchema>;

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export const incidentListResponseSchema = z.object({
  items: z.array(incidentSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export type IncidentListResponse = z.infer<typeof incidentListResponseSchema>;

export const updateStatusResponseSchema = incidentSchema.pick({
  id: true,
  status: true,
  updatedAt: true,
  version: true,
});
export type UpdateStatusResponse = z.infer<typeof updateStatusResponseSchema>;

export const userListResponseSchema = z.object({ items: z.array(userSummarySchema) });
export type UserListResponse = z.infer<typeof userListResponseSchema>;

export const serviceListResponseSchema = z.object({ items: z.array(z.string()) });
export type ServiceListResponse = z.infer<typeof serviceListResponseSchema>;

const count = z.number().int().nonnegative();

/** GET /api/incidents/stats: the numbers behind the overview above the list. */
export const incidentStatsSchema = z.object({
  generatedAt: isoDateTime,
  open: z.object({
    total: count,
    unassigned: count,
    bySeverity: z.record(incidentSeveritySchema, count),
  }),
  byStatus: z.record(incidentStatusSchema, count),
  /** Incidents created in the last 7 days, from creation to the first move out of triggered. Null with no data. */
  meanTimeToAcknowledgeMs: z.number().nonnegative().nullable(),
  /** Incidents created in the last 7 days, from creation to resolved. Null with no data. */
  meanTimeToResolveMs: z.number().nonnegative().nullable(),
  /**
   * Incidents created in each hour of the last 7 days, oldest first. `start` is the
   * whole hour the first bucket begins at; the last bucket is the current hour.
   */
  createdPerHour: z.object({
    start: isoDateTime,
    counts: z.array(count).length(7 * 24),
  }),
});
export type IncidentStats = z.infer<typeof incidentStatsSchema>;

/** GET /api/me: who is signed in and what their role allows. */
export const sessionSchema = z.object({
  user: userSummarySchema,
  role: z.enum(ROLES),
});
export type Session = z.infer<typeof sessionSchema>;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export const API_ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_STATUS_TRANSITION',
  'INCIDENT_NOT_FOUND',
  'NOT_FOUND',
  'INCIDENT_VERSION_CONFLICT',
  'FORBIDDEN',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
  'GATEWAY_TIMEOUT',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** `code` stays a plain string so unknown future codes don't fail validation. */
export const apiErrorBodySchema = z.object({
  code: z.string(),
  message: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  currentVersion: z.number().int().optional(),
});
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

// ---------------------------------------------------------------------------
// Real-time events (GET /api/incidents/events, text/event-stream)
// ---------------------------------------------------------------------------

export const INCIDENT_EVENT_TYPES = [
  'incident.created',
  'incident.updated',
  'incident.assigned',
  'incident.note_added',
] as const;
export type IncidentEventType = (typeof INCIDENT_EVENT_TYPES)[number];

export const incidentEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('incident.created'),
    actor: userSummarySchema,
    incident: incidentSchema,
  }),
  z.object({
    type: z.literal('incident.updated'),
    actor: userSummarySchema,
    incident: incidentSchema.pick({ id: true, status: true, updatedAt: true, version: true }),
  }),
  z.object({
    type: z.literal('incident.assigned'),
    actor: userSummarySchema,
    incident: incidentSchema.pick({ id: true, assignee: true, updatedAt: true, version: true }),
  }),
  z.object({
    type: z.literal('incident.note_added'),
    actor: userSummarySchema,
    incident: incidentSchema.pick({ id: true, updatedAt: true }),
    note: incidentNoteSchema,
  }),
]);
export type IncidentEvent = z.infer<typeof incidentEventSchema>;
