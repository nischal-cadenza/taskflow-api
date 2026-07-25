import {
  errored,
  hasMore,
  idle,
  loaded,
  loading,
  pagedError,
  pagedIdle,
  pagedLoaded,
  pagedLoading,
  type PagedState,
  type UiProblem,
} from './async-state';

const problem: UiProblem = {
  kind: 'server',
  title: 'Something went wrong',
  retryable: true,
};

describe('AsyncState', () => {
  it('models the four lifecycle states', () => {
    expect(idle().status).toBe('idle');
    expect(loading().status).toBe('loading');
    expect(loaded(42)).toEqual({ status: 'loaded', data: 42 });
    expect(errored(problem)).toEqual({ status: 'error', problem });
  });
});

describe('PagedState', () => {
  const page1 = { items: ['a', 'b'], page: 1, pageSize: 2, totalCount: 5, totalPages: 3 };
  const page2 = { items: ['c', 'd'], page: 2, pageSize: 2, totalCount: 5, totalPages: 3 };

  it('starts empty and idle', () => {
    const state = pagedIdle<string>();
    expect(state.items).toEqual([]);
    expect(state.status).toBe('idle');
    expect(hasMore(state)).toBe(false);
  });

  it('is "loading" on first load and "loading-more" when items already exist', () => {
    const first = pagedLoading(pagedIdle<string>());
    expect(first.status).toBe('loading');

    const withItems = pagedLoaded(first, page1);
    const more = pagedLoading(withItems);
    expect(more.status).toBe('loading-more');
    expect(more.items).toEqual(['a', 'b']);
  });

  it('replaces items for page 1 and appends for later pages, tracking truthful totals', () => {
    let state: PagedState<string> = pagedIdle<string>();
    state = pagedLoaded(state, page1);
    expect(state.items).toEqual(['a', 'b']);
    expect(state.totalCount).toBe(5);
    expect(hasMore(state)).toBe(true);

    state = pagedLoaded(state, page2);
    expect(state.items).toEqual(['a', 'b', 'c', 'd']);
    expect(state.page).toBe(2);

    // A fresh page-1 result (e.g. after filters change) replaces, never appends.
    state = pagedLoaded(state, page1);
    expect(state.items).toEqual(['a', 'b']);
  });

  it('tolerates a null items payload', () => {
    const state = pagedLoaded(pagedIdle<string>(), {
      items: null,
      page: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 0,
    });
    expect(state.items).toEqual([]);
    expect(state.status).toBe('loaded');
  });

  it('keeps already-loaded items when a later page fails', () => {
    let state = pagedLoaded(pagedIdle<string>(), page1);
    state = pagedError(state, problem);
    expect(state.status).toBe('error');
    expect(state.problem).toEqual(problem);
    expect(state.items).toEqual(['a', 'b']);
  });
});
