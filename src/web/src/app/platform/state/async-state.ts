/**
 * Uniform async lifecycle backing for FR-029's loading/empty/error triad.
 * Server data always flows through one of these shapes; components render
 * states from them, never from ad-hoc booleans.
 */

export type ProblemKind =
  'validation' | 'auth' | 'forbidden' | 'not-found' | 'conflict' | 'server' | 'network';

/** Plain-language, UI-safe form of a platform problem (never raw payloads). */
export interface UiProblem {
  kind: ProblemKind;
  title: string;
  detail?: string;
  fieldErrors?: Record<string, string[]>;
  retryable: boolean;
}

export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; data: T }
  | { status: 'error'; problem: UiProblem };

export const idle = <T>(): AsyncState<T> => ({ status: 'idle' });
export const loading = <T>(): AsyncState<T> => ({ status: 'loading' });
export const loaded = <T>(data: T): AsyncState<T> => ({ status: 'loaded', data });
export const errored = <T>(problem: UiProblem): AsyncState<T> => ({ status: 'error', problem });

/**
 * Structural match for the generated PagedResultOf* models, whose numeric
 * fields arrive as `number | string` (OpenAPI integer widening); pagedLoaded
 * normalizes them so PagedState always holds real numbers.
 */
export interface PagedSlice<T> {
  items?: T[] | null;
  page: number | string;
  pageSize?: number | string;
  totalCount: number | string;
  totalPages?: number | string;
}

/**
 * Accumulating list state for load-more surfaces (board columns, list view,
 * comments, activity). Counts always come from the platform (FR-032).
 */
export interface PagedState<T> {
  items: T[];
  page: number;
  totalCount: number;
  totalPages: number;
  status: 'idle' | 'loading' | 'loading-more' | 'loaded' | 'error';
  problem?: UiProblem;
}

export const pagedIdle = <T>(): PagedState<T> => ({
  items: [],
  page: 0,
  totalCount: 0,
  totalPages: 0,
  status: 'idle',
});

export const pagedLoading = <T>(previous: PagedState<T>): PagedState<T> => ({
  ...previous,
  status: previous.items.length > 0 ? 'loading-more' : 'loading',
  problem: undefined,
});

/** Page 1 replaces (fresh query); later pages append (load-more). */
export const pagedLoaded = <T>(previous: PagedState<T>, slice: PagedSlice<T>): PagedState<T> => {
  const received = slice.items ?? [];
  const page = Number(slice.page);
  return {
    items: page > 1 ? [...previous.items, ...received] : received,
    page,
    totalCount: Number(slice.totalCount),
    totalPages: Number(slice.totalPages ?? 0),
    status: 'loaded',
    problem: undefined,
  };
};

/** Failures keep what is already on screen (US5: no broken half-states). */
export const pagedError = <T>(previous: PagedState<T>, problem: UiProblem): PagedState<T> => ({
  ...previous,
  status: 'error',
  problem,
});

export const hasMore = <T>(state: PagedState<T>): boolean => state.page < state.totalPages;
