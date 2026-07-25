import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { ToastService } from '../../../design-system/toast';
import { pagedTasks, settle, task } from '../../../testing/fixtures';
import { Board } from './board';
import { List } from './list';
import { BOARD_STATUSES, WorkspaceState } from './workspace-state';

describe('Status moves', () => {
  let controller: HttpTestingController;
  let state: WorkspaceState;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Board, List],
      providers: [
        provideApiConfiguration(''),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    state = TestBed.inject(WorkspaceState);
  });

  afterEach(() => controller.verify());

  const seedColumns = async () => {
    state.openProject('project-1');
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1')
      .flush({
        id: 'project-1',
        name: 'P',
        description: null,
        owner: { id: 'u', displayName: 'O', email: 'o@x' },
        createdAtUtc: '',
        updatedAtUtc: '',
      });
    for (const status of BOARD_STATUSES) {
      controller
        .expectOne((r) => r.url.includes('/tasks') && r.params.get('Status') === status)
        .flush(
          pagedTasks(status === 'To Do' ? [task({ id: 't1', title: 'Move me' })] : [], {
            totalCount: status === 'To Do' ? 1 : 0,
          }),
        );
    }
    await settle();
  };

  it('moves optimistically between columns and persists via a single-field update', async () => {
    await seedColumns();

    void state.moveTask(state.columns()['To Do'].items[0], 'In Review');
    // Optimistic: card moved before the platform answers.
    expect(state.columns()['To Do'].items).toHaveLength(0);
    expect(state.columns()['In Review'].items.map((t) => t.id)).toEqual(['t1']);
    expect(state.columns()['To Do'].totalCount).toBe(0);
    expect(state.columns()['In Review'].totalCount).toBe(1);
    await settle();

    const patch = controller.expectOne((r) => r.url === '/api/v1/tasks/t1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ status: 'In Review' });
    patch.flush({ ...task({ id: 't1' }), status: 'In Review' });
    await settle();

    expect(state.columns()['In Review'].items[0].status).toBe('In Review');
  });

  it('rolls back and offers retry through a toast when the save fails', async () => {
    await seedColumns();
    const toasts = TestBed.inject(ToastService);

    void state.moveTask(state.columns()['To Do'].items[0], 'Done');
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t1')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    // Reverted to the source column with truthful counts.
    expect(state.columns()['To Do'].items.map((t) => t.id)).toEqual(['t1']);
    expect(state.columns()['Done'].items).toHaveLength(0);
    expect(state.columns()['To Do'].totalCount).toBe(1);

    const toast = toasts.toasts()[0];
    expect(toast.text).toMatch(/not saved|couldn.t|wasn.t/i);
    expect(toast.action?.label).toMatch(/retry/i);

    // Retry re-issues the update.
    toast.action?.run();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t1')
      .flush({ ...task({ id: 't1' }), status: 'Done' });
    await settle();
    expect(state.columns()['Done'].items.map((t) => t.id)).toEqual(['t1']);
  });

  it('offers a keyboard move menu on the board card', async () => {
    await seedColumns();
    const fixture = TestBed.createComponent(Board);
    await fixture.whenStable();

    const menu = fixture.nativeElement.querySelector(
      '[data-testid="task-card"] select[data-testid="status-menu"]',
    ) as HTMLSelectElement;
    expect(menu).not.toBeNull();
    expect(menu.getAttribute('aria-label')).toMatch(/status|move/i);

    menu.value = 'Done';
    menu.dispatchEvent(new Event('change'));
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t1')
      .flush({ ...task({ id: 't1' }), status: 'Done' });
    await settle();
    expect(state.columns()['Done'].items).toHaveLength(1);
  });

  it('offers the same move control on a list row', async () => {
    state.currentProjectId = 'project-1';
    void state.loadList();
    await settle();
    controller
      .expectOne((r) => r.url.includes('/tasks') && r.params.get('Status') === null)
      .flush(pagedTasks([task({ id: 't9', title: 'Row move' })]));
    await settle();

    const fixture = TestBed.createComponent(List);
    await fixture.whenStable();

    const menu = fixture.nativeElement.querySelector(
      '[data-testid="list-row"] select[data-testid="status-menu"]',
    ) as HTMLSelectElement;
    expect(menu).not.toBeNull();

    menu.value = 'In Progress';
    menu.dispatchEvent(new Event('change'));
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t9')
      .flush({ ...task({ id: 't9' }), status: 'In Progress' });
    await settle();
    expect(state.list().items[0].status).toBe('In Progress');
  });
});
