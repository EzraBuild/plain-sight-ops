import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '@/test/msw-server';
import { apiRequest } from './client';
import { ApiError, getErrorMessage } from './errors';
import { incidentListResponseSchema, incidentSchema } from './schemas';

function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  return promise.then(
    () => {
      throw new Error('Expected the request to fail');
    },
    (error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      return error as ApiError;
    },
  );
}

describe('apiRequest', () => {
  it('returns the validated payload', async () => {
    const incident = await apiRequest('/incidents/INC-1042', { schema: incidentSchema });
    expect(incident.id).toBe('INC-1042');
  });

  it('maps an error body onto the error', async () => {
    const error = await failureOf(
      apiRequest('/incidents/INC-1042/status', {
        method: 'PATCH',
        body: { status: 'resolved', version: 999 },
        schema: incidentSchema,
      }),
    );
    expect(error).toMatchObject({ kind: 'http', status: 409, code: 'INCIDENT_VERSION_CONFLICT', isConflict: true });
    expect(error.currentVersion).toEqual(expect.any(Number));
  });

  it('rejects payloads that do not match the schema', async () => {
    server.use(http.get('/api/incidents', () => HttpResponse.json({ items: 'not a list' })));
    const error = await failureOf(apiRequest('/incidents', { schema: incidentListResponseSchema }));
    expect(error.kind).toBe('invalid-response');
  });

  it('reports network failures', async () => {
    const error = await failureOf(
      apiRequest('/incidents', { schema: incidentListResponseSchema, headers: { 'X-Mock-Failure': 'network' } }),
    );
    expect(error).toMatchObject({ kind: 'network', isRetryable: true });
  });

  it('times out slow responses', async () => {
    const error = await failureOf(
      apiRequest('/incidents', {
        schema: incidentListResponseSchema,
        timeoutMs: 50,
        headers: { 'X-Mock-Delay': '2000' },
      }),
    );
    expect(error).toMatchObject({ kind: 'timeout', isRetryable: true });
  });

  it('distinguishes caller cancellation from a timeout', async () => {
    const controller = new AbortController();
    const request = apiRequest('/incidents', {
      schema: incidentListResponseSchema,
      signal: controller.signal,
      headers: { 'X-Mock-Delay': '2000' },
    });
    controller.abort();
    expect((await failureOf(request)).kind).toBe('aborted');
  });
});

describe('getErrorMessage', () => {
  it('never exposes the server message', async () => {
    server.use(
      http.get('/api/incidents', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'NullPointerException at Db.java:42' }, { status: 500 }),
      ),
    );
    const error = await failureOf(apiRequest('/incidents', { schema: incidentListResponseSchema }));
    expect(getErrorMessage(error)).toBe('Something went wrong on our side. Please try again.');
  });

  it('explains conflicts in plain language', () => {
    const error = new ApiError('http', 'conflict', {
      status: 409,
      body: { code: 'INCIDENT_VERSION_CONFLICT', message: 'x' },
    });
    expect(getErrorMessage(error)).toMatch(/someone else changed this incident/i);
  });

  it('handles errors that did not come from the API', () => {
    expect(getErrorMessage(new TypeError('boom'))).toBe('Something went wrong. Please try again.');
  });
});
