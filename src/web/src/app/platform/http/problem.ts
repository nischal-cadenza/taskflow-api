import { HttpErrorResponse } from '@angular/common/http';
import type { UiProblem } from '../state/async-state';

/**
 * Maps any transport failure to a plain-language UiProblem (FR-029: raw
 * technical text is never shown). Platform problem titles/details are RFC 9457
 * fields written for humans, so short ones pass through; traceIds never do.
 */
export function toUiProblem(error: unknown): UiProblem {
  if (error instanceof HttpErrorResponse) {
    const body = isRecord(error.error) ? error.error : {};
    const title = safeText(body['title']);
    const detail = safeText(body['detail']);

    if (error.status === 0) {
      return {
        kind: 'network',
        title: "Can't reach TaskFlow right now.",
        detail: 'Check your connection and try again.',
        retryable: true,
      };
    }
    if (error.status === 400) {
      return {
        kind: 'validation',
        title: title ?? 'Some of that input was not accepted.',
        detail,
        fieldErrors: normalizeFieldErrors(body['errors']),
        retryable: false,
      };
    }
    if (error.status === 401) {
      return {
        kind: 'auth',
        title: 'Your session has ended.',
        detail: 'Sign in again to continue.',
        retryable: false,
      };
    }
    if (error.status === 403) {
      return {
        kind: 'forbidden',
        title: title ?? "You can't do that here.",
        detail,
        retryable: false,
      };
    }
    if (error.status === 404) {
      return {
        kind: 'not-found',
        title: "This item isn't available.",
        detail: 'It may have been removed, or the address may be wrong.',
        retryable: false,
      };
    }
    if (error.status === 409) {
      return {
        kind: 'conflict',
        title: title ?? 'That change clashes with the current state.',
        detail,
        retryable: false,
      };
    }
    return {
      kind: 'server',
      title: 'Something went wrong on our side.',
      detail: 'Please try again in a moment.',
      retryable: true,
    };
  }

  return {
    kind: 'server',
    title: 'Something unexpected went wrong.',
    detail: 'Please try again.',
    retryable: true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Human-written short strings only — never dumps, ids, or stack shapes. */
function safeText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 200
    ? value
    : undefined;
}

function normalizeFieldErrors(errors: unknown): Record<string, string[]> | undefined {
  if (!isRecord(errors)) return undefined;

  const normalized: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(errors)) {
    if (Array.isArray(messages)) {
      const texts = messages.filter((message): message is string => typeof message === 'string');
      if (texts.length > 0) normalized[field] = texts;
    }
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}
