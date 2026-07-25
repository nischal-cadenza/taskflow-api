import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { provideRouter } from '@angular/router';
import { pagedTasks, settle, task } from '../../../testing/fixtures';
import { List } from './list';
import { ViewToggle } from './view-toggle';
import { VIEW_STORAGE_KEY, WorkspaceState } from './workspace-state';

describe('List view', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [List, ViewToggle],
      providers: [
        provideApiConfiguration(''),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('renders the same task facts as rows', async () => {
    const state = TestBed.inject(WorkspaceState);
    state.currentProjectId = 'project-1';
    state.loadList();
    await settle();

    const request = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
    );
    request.flush(
      pagedTasks([
        task({
          id: 't1',
          title: 'Fix invoice export',
          priority: 'Critical',
          isOverdue: true,
          dueDate: '2026-07-20',
        }),
        task({ id: 't2', title: 'Design empty states', status: 'In Progress', assignee: null }),
      ]),
    );
    await settle();

    const fixture = TestBed.createComponent(List);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const rows = element.querySelectorAll('[data-testid="list-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Fix invoice export');
    expect(rows[0].textContent).toContain('Critical');
    expect(rows[0].textContent).toContain('Overdue');
    expect(rows[1].textContent).toContain('In Progress');
    expect(rows[1].textContent).toContain('Unassigned');
  });

  it('toggles between board and list, persisting the choice for the session', async () => {
    const state = TestBed.inject(WorkspaceState);
    const fixture = TestBed.createComponent(ViewToggle);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const boardButton = element.querySelector('[data-testid="view-board"]') as HTMLButtonElement;
    const listButton = element.querySelector('[data-testid="view-list"]') as HTMLButtonElement;
    expect(boardButton.getAttribute('aria-pressed')).toBe('true');

    listButton.click();
    await fixture.whenStable();

    expect(state.view()).toBe('list');
    expect(listButton.getAttribute('aria-pressed')).toBe('true');
    expect(boardButton.getAttribute('aria-pressed')).toBe('false');
    expect(sessionStorage.getItem(VIEW_STORAGE_KEY)).toBe('list');
  });

  it('sorts by due date ascending via the header control, null due dates last (server-side)', async () => {
    const state = TestBed.inject(WorkspaceState);
    state.currentProjectId = 'project-1';
    void state.loadList();
    await settle();
    controller
      .expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
      )
      .flush(pagedTasks([task({ id: 't1' })]));
    await settle();

    const fixture = TestBed.createComponent(List);
    await fixture.whenStable();

    const dueHeader = fixture.nativeElement.querySelector(
      'button[data-testid="sort-dueDate"]',
    ) as HTMLButtonElement;
    expect(dueHeader).not.toBeNull();
    dueHeader.click();
    await settle();

    const sorted = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('SortBy') === 'dueDate',
    );
    expect(sorted.request.params.get('SortDir')).toBe('asc');
    sorted.flush(
      pagedTasks([
        task({ id: 'near', dueDate: '2026-07-25' }),
        task({ id: 'far', dueDate: '2026-09-01' }),
      ]),
    );
    await settle();
    await fixture.whenStable();

    const rows = fixture.nativeElement.querySelectorAll('[data-testid="list-row"]');
    expect(rows).toHaveLength(2);
    expect(state.sort().by).toBe('dueDate');
    expect(state.sort().dir).toBe('asc');
  });

  it('distinguishes a filtered-empty state (clear action) from a plain empty project', async () => {
    const state = TestBed.inject(WorkspaceState);
    state.currentProjectId = 'project-1';
    state.updateFilters({ search: 'zzz' });
    await settle();
    for (const status of ['To Do', 'In Progress', 'In Review', 'Done']) {
      controller
        .expectOne(
          (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
        )
        .flush(pagedTasks([]));
    }
    void state.loadList();
    await settle();
    controller
      .expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
      )
      .flush(pagedTasks([]));
    await settle();

    const fixture = TestBed.createComponent(List);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toMatch(/no tasks match/i);
    const clear = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.match(/clear filters/i),
    ) as HTMLButtonElement;
    expect(clear).toBeDefined();

    clear.click();
    await settle();
    for (const status of ['To Do', 'In Progress', 'In Review', 'Done']) {
      controller
        .expectOne(
          (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
        )
        .flush(pagedTasks([]));
    }
    controller
      .expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === null,
      )
      .flush(pagedTasks([]));
    await settle();
    await fixture.whenStable();
    expect(element.textContent).toMatch(/no tasks here yet/i);
  });
});
