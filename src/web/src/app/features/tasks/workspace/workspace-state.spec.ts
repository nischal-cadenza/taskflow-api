import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { SessionStore } from '../../../platform/auth/session-store';
import { demoAuth, pagedTasks, project, settle, task } from '../../../testing/fixtures';
import { BOARD_STATUSES, VIEW_STORAGE_KEY, WorkspaceState } from './workspace-state';

describe('WorkspaceState', () => {
  let controller: HttpTestingController;
  let state: WorkspaceState;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('opens a project with one status-filtered query per column at the platform page cap', async () => {
    state = TestBed.inject(WorkspaceState);
    state.openProject('project-1');
    await settle();

    controller.expectOne((r) => r.url === '/api/v1/projects/project-1').flush(project());

    for (const status of BOARD_STATUSES) {
      const request = controller.expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
      );
      expect(request.request.params.get('PageSize')).toBe('100');
      request.flush(
        pagedTasks([task({ id: `t-${status}`, status, title: `${status} item` })], {
          totalCount: status === 'Done' ? 41 : 1,
          totalPages: status === 'Done' ? 1 : 1,
        }),
      );
    }
    await settle();

    expect(state.project().status).toBe('loaded');
    expect(state.columns()['To Do'].items[0].title).toBe('To Do item');
    // Column counts are the platform's totals, not the loaded length (FR-008).
    expect(state.columns()['Done'].totalCount).toBe(41);
  });

  it('keeps a failed column retryable while other columns stay loaded', async () => {
    state = TestBed.inject(WorkspaceState);
    state.openProject('project-1');
    await settle();

    controller.expectOne((r) => r.url === '/api/v1/projects/project-1').flush(project());
    for (const status of BOARD_STATUSES) {
      const request = controller.expectOne(
        (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
      );
      if (status === 'In Review') {
        request.flush(null, { status: 500, statusText: 'Server Error' });
      } else {
        request.flush(pagedTasks([task({ status })]));
      }
    }
    await settle();

    expect(state.columns()['To Do'].status).toBe('loaded');
    expect(state.columns()['In Review'].status).toBe('error');
    expect(state.columns()['In Review'].problem?.retryable).toBe(true);

    state.loadColumn('In Review');
    await settle();
    controller
      .expectOne(
        (r) =>
          r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === 'In Review',
      )
      .flush(pagedTasks([task({ status: 'In Review' })]));
    await settle();

    expect(state.columns()['In Review'].status).toBe('loaded');
  });

  it('defaults to the board view and persists an explicit choice for the session', () => {
    state = TestBed.inject(WorkspaceState);
    expect(state.view()).toBe('board');

    state.setView('list');
    expect(sessionStorage.getItem(VIEW_STORAGE_KEY)).toBe('list');
  });

  it('restores the persisted view after a reload within the session (FR-011)', () => {
    sessionStorage.setItem(VIEW_STORAGE_KEY, 'list');
    state = TestBed.inject(WorkspaceState);
    expect(state.view()).toBe('list');
  });

  it('is forgotten on sign-out along with the session', () => {
    state = TestBed.inject(WorkspaceState);
    state.setView('list');

    const session = TestBed.inject(SessionStore);
    session.start(demoAuth);
    session.clear();

    expect(sessionStorage.getItem(VIEW_STORAGE_KEY)).toBeNull();
  });
});
