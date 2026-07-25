import { OverlayContainer } from '@angular/cdk/overlay';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { AppDialog } from '../../design-system/dialog';
import { pagedTasks, settle, task } from '../../testing/fixtures';
import { BOARD_STATUSES, WorkspaceState } from './workspace/workspace-state';
import { unsavedChangesGuard, type ConfirmsDiscard } from './form-guard';

describe('unsavedChangesGuard (FR-021 discard confirmation)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  const runGuard = (component: ConfirmsDiscard) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(component, {} as never, {} as never, {} as never),
    );

  it('lets a pristine form leave silently', async () => {
    const result = await runGuard({ confirmDiscard: () => true });
    expect(result).toBe(true);
  });

  it('asks before discarding unsaved input and honors the answer', async () => {
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const pending = runGuard({
      // Delegate to the shared confirm dialog, as the form component does.
      confirmDiscard: () =>
        TestBed.inject(AppDialog).confirm({
          title: 'Discard changes?',
          message: 'Unsaved input will be lost.',
        }),
    });
    await settle();

    expect(overlay.textContent).toContain('Discard changes?');
    (overlay.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click();
    await expect(pending).resolves.toBe(false);
  });
});

describe('WorkspaceState.deleteTask (FR-021 permanence)', () => {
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

  it('removes the task from every view with truthful counts after a 204', async () => {
    void state.loadColumn('To Do');
    await settle();
    controller
      .expectOne((r) => r.params.get('Status') === 'To Do')
      .flush(pagedTasks([task({ id: 't1' }), task({ id: 't2', title: 'Keep me' })]));
    await settle();
    expect(state.columns()['To Do'].totalCount).toBe(2);

    const pending = state.deleteTask(task({ id: 't1' }));
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t1' && r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    await expect(pending).resolves.toBe(true);

    expect(state.columns()['To Do'].items.map((t) => t.id)).toEqual(['t2']);
    expect(state.columns()['To Do'].totalCount).toBe(1);
  });

  it('keeps the task and reports the failure when deletion is refused', async () => {
    void state.loadColumn('To Do');
    await settle();
    controller
      .expectOne((r) => r.params.get('Status') === 'To Do')
      .flush(pagedTasks([task({ id: 't1' })]));
    await settle();

    const pending = state.deleteTask(task({ id: 't1' }));
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/t1' && r.method === 'DELETE')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await expect(pending).resolves.toBe(false);

    expect(state.columns()['To Do'].items.map((t) => t.id)).toEqual(['t1']);
    for (const status of BOARD_STATUSES) {
      expect(state.columns()[status].status).not.toBe('loading');
    }
  });
});
