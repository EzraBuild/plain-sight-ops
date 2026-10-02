import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/errors';
import { shouldRetry } from './query-client';

const httpError = (status: number) => new ApiError('http', 'failed', { status });

describe('shouldRetry', () => {
  it('retries failures that may fix themselves', () => {
    expect(shouldRetry(0, new ApiError('network', 'offline'))).toBe(true);
    expect(shouldRetry(0, new ApiError('timeout', 'slow'))).toBe(true);
    expect(shouldRetry(1, httpError(503))).toBe(true);
  });

  it('never retries client errors, cancellations or bad payloads', () => {
    expect(shouldRetry(0, httpError(400))).toBe(false);
    expect(shouldRetry(0, httpError(404))).toBe(false);
    expect(shouldRetry(0, httpError(409))).toBe(false);
    expect(shouldRetry(0, new ApiError('aborted', 'cancelled'))).toBe(false);
    expect(shouldRetry(0, new ApiError('invalid-response', 'bad'))).toBe(false);
    expect(shouldRetry(0, new TypeError('bug'))).toBe(false);
  });

  it('gives up after two retries', () => {
    expect(shouldRetry(2, httpError(500))).toBe(false);
  });
});
