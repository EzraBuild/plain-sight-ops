import type { z } from 'zod';
import { ApiError } from './errors';
import { apiErrorBodySchema } from './schemas';

export const API_BASE_PATH = '/api';
export const DEFAULT_TIMEOUT_MS = 10_000;

export interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  /** Every response is validated: the API is a trust boundary. */
  schema: z.ZodType<T>;
  /** Caller-owned cancellation, e.g. the signal React Query passes to queryFn. */
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, schema, signal, timeoutMs = DEFAULT_TIMEOUT_MS, headers }: RequestOptions<T>,
): Promise<T> {
  // Absolute URL so the same code works in the browser and under Node's fetch in tests.
  const url = new URL(`${API_BASE_PATH}${path}`, window.location.origin);
  const timeout = AbortSignal.timeout(timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw new ApiError('aborted', `${method} ${path} was aborted`, { cause: error });
    if (timeout.aborted) throw new ApiError('timeout', `${method} ${path} timed out after ${timeoutMs} ms`, { cause: error });
    throw new ApiError('network', `${method} ${path} failed to reach the server`, { cause: error });
  }

  if (!response.ok) {
    const errorBody = apiErrorBodySchema.safeParse(await readJson(response));
    throw new ApiError('http', `${method} ${path} failed with ${response.status}`, {
      status: response.status,
      body: errorBody.success ? errorBody.data : undefined,
    });
  }

  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) {
    throw new ApiError('invalid-response', `${method} ${path} returned an unexpected payload`, {
      status: response.status,
      cause: parsed.error,
    });
  }
  return parsed.data;
}
