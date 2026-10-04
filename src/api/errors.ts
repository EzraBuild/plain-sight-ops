import type { ApiErrorBody } from './schemas';

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'aborted' | 'invalid-response';

interface ApiErrorDetails {
  status?: number;
  body?: ApiErrorBody;
  cause?: unknown;
}

/**
 * Every failure from the API client is an ApiError, so callers branch on
 * `kind`/`status` instead of guessing what fetch threw. `message` is for
 * developers; use `getErrorMessage` for anything shown to users.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly code: string | undefined;
  readonly fieldErrors: Record<string, string[]> | undefined;
  readonly currentVersion: number | undefined;

  constructor(kind: ApiErrorKind, message: string, { status, body, cause }: ApiErrorDetails = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.code = body?.code;
    this.fieldErrors = body?.fieldErrors;
    this.currentVersion = body?.currentVersion;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  /** Worth retrying automatically: the request may succeed on its own next time. */
  get isRetryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || (this.status !== undefined && this.status >= 500);
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * User-facing copy for a failure. Server-provided messages are never shown
 * as-is: API errors are untrusted input and may leak internals.
 */
export function getErrorMessage(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Please try again.';

  switch (error.kind) {
    case 'network':
      return "Can't reach the server. Check your connection and try again.";
    case 'timeout':
      return 'The server took too long to respond. Please try again.';
    case 'aborted':
      return 'The request was cancelled.';
    case 'invalid-response':
      return 'The server sent an unexpected response. Please try again later.';
    case 'http':
      break;
  }

  if (error.isConflict) return 'Someone else changed this incident first. The latest version has been loaded.';
  if (error.isNotFound) return "This incident doesn't exist or has been removed.";
  if (error.isForbidden) return "Your role doesn't allow this. Ask an admin if you need it done.";
  if (error.code === 'INVALID_STATUS_TRANSITION') return "That status change isn't allowed from the current status.";
  if (error.status === 400) return 'Some of the information is invalid. Check the form and try again.';
  return 'Something went wrong on our side. Please try again.';
}
