import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { demoSummary, label, settle } from '../../../testing/fixtures';
import { FilterBar } from './filter-bar';
import { WorkspaceState } from './workspace-state';

describe('FilterBar', () => {
  let controller: HttpTestingController;
  let state: WorkspaceState;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [FilterBar],
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    state = TestBed.inject(WorkspaceState);
    state.currentProjectId = 'project-1';
  });

  afterEach(() => controller.verify());

  const create = async () => {
    const fixture = TestBed.createComponent(FilterBar);
    await fixture.whenStable();
    // The bar loads pickers: project members and labels.
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/members')
      .flush({
        items: [{ user: demoSummary, addedAtUtc: '2026-06-01T00:00:00Z' }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1,
      });
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/labels')
      .flush({
        items: [label({ name: 'bug' })],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1,
      });
    await settle();
    await fixture.whenStable();
    return fixture;
  };

  const drainTaskQueries = () => {
    for (const request of controller.match((r) => r.url.includes('/tasks'))) {
      request.flush({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    }
  };

  it('offers pickers fed by project members and labels, single-select per dimension', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const assignee = element.querySelector(
      'select[data-testid="filter-assignee"]',
    ) as HTMLSelectElement;
    const labelSelect = element.querySelector(
      'select[data-testid="filter-label"]',
    ) as HTMLSelectElement;
    expect(assignee.textContent).toContain('Demo Driver');
    expect(labelSelect.textContent).toContain('bug');

    const status = element.querySelector(
      'select[data-testid="filter-status"]',
    ) as HTMLSelectElement;
    const priority = element.querySelector(
      'select[data-testid="filter-priority"]',
    ) as HTMLSelectElement;
    expect(status.querySelectorAll('option').length).toBe(5); // Any + 4 statuses
    expect(priority.querySelectorAll('option').length).toBe(5); // Any + 4 priorities
  });

  it('shows removable chips for each active filter and a clear-all control', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const priority = element.querySelector(
      'select[data-testid="filter-priority"]',
    ) as HTMLSelectElement;
    priority.value = priority.querySelector<HTMLOptionElement>('option[value="High"]')!.value;
    priority.dispatchEvent(new Event('change'));
    await settle();
    drainTaskQueries();
    await fixture.whenStable();

    const overdue = element.querySelector(
      'input[data-testid="filter-overdue"]',
    ) as HTMLInputElement;
    overdue.click();
    await settle();
    drainTaskQueries();
    await fixture.whenStable();

    const chips = element.querySelectorAll('[data-testid="filter-chip"]');
    expect(chips).toHaveLength(2);
    expect(Array.from(chips, (chip) => chip.textContent ?? '').join(' ')).toMatch(/High/);

    // Remove one chip.
    (chips[0].querySelector('button') as HTMLButtonElement).click();
    await settle();
    drainTaskQueries();
    await fixture.whenStable();
    expect(element.querySelectorAll('[data-testid="filter-chip"]')).toHaveLength(1);

    // Clear all.
    const clearAll = element.querySelector('[data-testid="filter-clear-all"]') as HTMLButtonElement;
    clearAll.click();
    await settle();
    drainTaskQueries();
    await fixture.whenStable();
    expect(element.querySelectorAll('[data-testid="filter-chip"]')).toHaveLength(0);
    expect(state.activeFilterCount()).toBe(0);
  });

  it('debounces live search and reflects the term as a removable chip', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const search = element.querySelector('input[data-testid="filter-search"]') as HTMLInputElement;

    vi.useFakeTimers();
    try {
      search.value = 'inv';
      search.dispatchEvent(new Event('input'));
      search.value = 'invoice';
      search.dispatchEvent(new Event('input'));

      vi.advanceTimersByTime(150);
      expect(state.filters().search).toBeUndefined(); // still within the debounce window

      vi.advanceTimersByTime(250);
      expect(state.filters().search).toBe('invoice'); // one update for the final term
    } finally {
      vi.useRealTimers();
    }
    await settle();
    drainTaskQueries();
    await fixture.whenStable();
    expect(element.querySelectorAll('[data-testid="filter-chip"]')).toHaveLength(1);
  });
});
