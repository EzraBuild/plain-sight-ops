/** One typed function per endpoint in docs/API.md. */
import { apiRequest } from './client';
import { toListSearchParams, type IncidentListQuery } from './list-query';
import {
  incidentListResponseSchema,
  incidentStatsSchema,
  incidentNoteSchema,
  incidentSchema,
  serviceListResponseSchema,
  sessionSchema,
  updateStatusResponseSchema,
  userListResponseSchema,
  type AddNoteRequest,
  type AssignIncidentRequest,
  type CreateIncidentRequest,
  type UpdateStatusRequest,
} from './schemas';

const incidentPath = (id: string) => `/incidents/${encodeURIComponent(id)}`;

export function fetchIncidents(query: IncidentListQuery, signal?: AbortSignal) {
  return apiRequest(`/incidents?${toListSearchParams(query)}`, { schema: incidentListResponseSchema, signal });
}

export function fetchIncidentStats(signal?: AbortSignal) {
  return apiRequest('/incidents/stats', { schema: incidentStatsSchema, signal });
}

export function fetchIncident(id: string, signal?: AbortSignal) {
  return apiRequest(incidentPath(id), { schema: incidentSchema, signal });
}

/** The key makes retries safe: the server returns the first result for a repeated key. */
export function createIncident(input: CreateIncidentRequest, idempotencyKey: string) {
  return apiRequest('/incidents', {
    method: 'POST',
    body: input,
    headers: { 'Idempotency-Key': idempotencyKey },
    schema: incidentSchema,
  });
}

export function updateIncidentStatus(id: string, body: UpdateStatusRequest) {
  return apiRequest(`${incidentPath(id)}/status`, { method: 'PATCH', body, schema: updateStatusResponseSchema });
}

export function assignIncident(id: string, body: AssignIncidentRequest) {
  return apiRequest(`${incidentPath(id)}/assignee`, { method: 'PATCH', body, schema: incidentSchema });
}

export function addIncidentNote(id: string, body: AddNoteRequest) {
  return apiRequest(`${incidentPath(id)}/notes`, { method: 'POST', body, schema: incidentNoteSchema });
}

export function fetchSession(signal?: AbortSignal) {
  return apiRequest('/me', { schema: sessionSchema, signal });
}

export async function fetchUsers(signal?: AbortSignal) {
  return (await apiRequest('/users', { schema: userListResponseSchema, signal })).items;
}

export async function fetchServices(signal?: AbortSignal) {
  return (await apiRequest('/services', { schema: serviceListResponseSchema, signal })).items;
}
