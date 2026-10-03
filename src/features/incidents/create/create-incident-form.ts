import { z } from 'zod';
import { createIncidentRequestSchema, incidentSeveritySchema, incidentStatusSchema } from '@/api/schemas';
import type { IncidentSeverity } from '@/domain/incident';

/**
 * Form values are what the inputs hold (strings, '' for "nothing picked");
 * the output is a valid API request. Length rules and messages come straight
 * from the shared request schema, so client and server always agree.
 */
export const createIncidentFormSchema = z.object({
  title: createIncidentRequestSchema.shape.title,
  description: createIncidentRequestSchema.shape.description,
  severity: z.string().pipe(incidentSeveritySchema),
  service: createIncidentRequestSchema.shape.service,
  status: z.string().pipe(incidentStatusSchema),
  assigneeId: z.string().transform((value) => value || null),
});

export type CreateIncidentFormValues = z.input<typeof createIncidentFormSchema>;
export type CreateIncidentFormOutput = z.output<typeof createIncidentFormSchema>;

/** In display order, which is also the order focus moves through errors. */
export const CREATE_INCIDENT_FIELDS = [
  'title',
  'description',
  'severity',
  'service',
  'status',
  'assigneeId',
] as const satisfies readonly (keyof CreateIncidentFormValues)[];

export const EMPTY_CREATE_INCIDENT_FORM: CreateIncidentFormValues = {
  title: '',
  description: '',
  severity: '',
  service: '',
  status: 'triggered',
  assigneeId: '',
};

export const SEVERITY_DESCRIPTIONS: Record<IncidentSeverity, string> = {
  critical: 'Outage or data loss affecting customers',
  high: 'A major feature is degraded for many users',
  medium: 'Partial degradation with a workaround',
  low: 'Minor issue with little or no customer impact',
};
