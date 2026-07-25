import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { pagedTasks, settle, task } from '../../../testing/fixtures';
import { BOARD_STATUSES, WorkspaceState } from './workspace-state';

describe('Workspace filters (single-select per dimension → query mapping)', () => {
  let controller: HttpTestingController;
  let state: WorkspaceState;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    });
    controller = TestBed.inject(HttpTestingController);
    state = TestBed.inject(WorkspaceState);
    state.currentProjectId = 'project-1';
  });

  afterEach(() => controller.verify());

  const flushColumns = (expectedParams: Record<string, string | null> = {}) => {
    for (const status of BOARD_STATUSES) {
      const request = controller.expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
      );
      for (const [key, value] of Object.entries(expectedParams)) {
        expect(request.request.params.get(key), `${key} for ${status}`).toBe(value);
      }
      request.flush(pagedTasks([task({ status })]));
    }
  };

  it('combines search with one value per dimension across all column queries', async () => {
    state.updateFilters({
      search: 'invoice',
      priority: 'High',
      overdue: true,
      assigneeId: 'user-9',
    });
    await settle();

    flushColumns({
      Search: 'invoice',
      Priority: 'High',
      Overdue: 'true',
      AssigneeId: 'user-9',
      LabelId: null,
    });
    await settle();

    expect(state.activeFilterCount()).toBe(4);
  });

  it('collapses the board to the matching column while a status filter is active', async () => {
    state.updateFilters({ status: 'In Review' });
    await settle();

    // Only ONE query — the matching column; the other three are not fetched.
    const request = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === 'In Review',
    );
    request.flush(pagedTasks([task({ status: 'In Review' })]));
    await settle();

    expect(state.visibleStatuses()).toEqual(['In Review']);
    expect(state.activeFilterCount()).toBe(1);
  });

  it('clearing one dimension keeps the others; clearing all resets and refetches everything', async () => {
    state.updateFilters({ search: 'x', priority: 'Low' });
    await settle();
    flushColumns({ Search: 'x', Priority: 'Low' });
    await settle();

    state.updateFilters({ priority: undefined });
    await settle();
    flushColumns({ Search: 'x', Priority: null });
    await settle();
    expect(state.activeFilterCount()).toBe(1);

    state.clearFilters();
    await settle();
    flushColumns({ Search: null, Priority: null });
    await settle();
    expect(state.activeFilterCount()).toBe(0);
    expect(state.visibleStatuses()).toEqual([...BOARD_STATUSES]);
  });

  it('maps due-date range and sort onto the list query, defaulting to newest-first', async () => {
    state.updateFilters({ dueFrom: '2026-07-01', dueTo: '2026-07-31' });
    await settle();
    flushColumns({ DueFrom: '2026-07-01', DueTo: '2026-07-31' });
    await settle();

    void state.loadList();
    await settle();
    const listRequest = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
    );
    expect(listRequest.request.params.get('DueFrom')).toBe('2026-07-01');
    expect(listRequest.request.params.get('SortBy')).toBe(null); // platform default createdAt
    listRequest.flush(pagedTasks([task()]));
    await settle();

    state.setSort('dueDate', 'asc');
    await settle();
    const sorted = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
    );
    expect(sorted.request.params.get('SortBy')).toBe('dueDate');
    expect(sorted.request.params.get('SortDir')).toBe('asc');
    sorted.flush(pagedTasks([task()]));
    await settle();
    expect(state.sort().by).toBe('dueDate');
  });

  it('loads further column pages with load-more, appending without losing items', async () => {
    void state.loadColumn('To Do');
    await settle();
    controller
      .expectOne((r) => r.params.get('Status') === 'To Do' && r.params.get('Page') === '1')
      .flush(pagedTasks([task({ id: 'a' })], { page: 1, totalCount: 120, totalPages: 2 }));
    await settle();
    expect(state.columns()['To Do'].items).toHaveLength(1);

    void state.loadColumn('To Do', 2);
    await settle();
    controller
      .expectOne((r) => r.params.get('Status') === 'To Do' && r.params.get('Page') === '2')
      .flush(pagedTasks([task({ id: 'b' })], { page: 2, totalCount: 120, totalPages: 2 }));
    await settle();

    expect(state.columns()['To Do'].items.map((t) => t.id)).toEqual(['a', 'b']);
    expect(state.columns()['To Do'].totalCount).toBe(120);
  });
});
