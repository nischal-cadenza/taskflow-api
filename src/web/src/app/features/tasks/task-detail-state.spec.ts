import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { activityEntry, comment, paged, settle, task } from '../../testing/fixtures';
import { TaskDetailState } from './task-detail-state';

describe('TaskDetailState', () => {
  let controller: HttpTestingController;
  let state: TaskDetailState;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    });
    controller = TestBed.inject(HttpTestingController);
    state = TestBed.inject(TaskDetailState);
  });

  afterEach(() => controller.verify());

  const openTask = async () => {
    state.open('task-1');
    await settle();
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-1').flush(task());
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments')
      .flush(paged([comment()], { totalCount: 25, totalPages: 2 }));
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/activity')
      .flush(paged([activityEntry()]));
    await settle();
  };

  it('opens a task by loading task, comments, and activity together', async () => {
    await openTask();

    expect(state.task().status).toBe('loaded');
    expect(state.comments().items).toHaveLength(1);
    expect(state.activity().items).toHaveLength(1);
    expect(state.comments().totalCount).toBe(25);
  });

  it('loads further comment pages, appending without losing place (FR-025)', async () => {
    await openTask();

    void state.loadComments(2);
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments' && r.params.get('page') === '2')
      .flush(
        paged([comment({ id: 'comment-2', body: 'Second page' })], {
          page: 2,
          totalCount: 25,
          totalPages: 2,
        }),
      );
    await settle();

    expect(state.comments().items.map((c) => c.id)).toEqual(['comment-1', 'comment-2']);
  });

  it('adds a comment to the end of the thread (oldest-first order)', async () => {
    await openTask();

    const pending = state.addComment('A brand-new remark');
    await settle();
    const request = controller.expectOne(
      (r) => r.url === '/api/v1/tasks/task-1/comments' && r.method === 'POST',
    );
    expect(request.request.body).toEqual({ body: 'A brand-new remark' });
    request.flush(comment({ id: 'comment-9', body: 'A brand-new remark' }), {
      status: 201,
      statusText: 'Created',
    });
    await expect(pending).resolves.toBe(true);

    expect(state.comments().items.at(-1)?.id).toBe('comment-9');
    expect(state.comments().totalCount).toBe(26);
  });

  it('updates an own comment in place (edited marker comes from the platform)', async () => {
    await openTask();

    void state.updateComment('comment-1', 'Revised.');
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/comments/comment-1')
      .flush(comment({ body: 'Revised.', isEdited: true }));
    await settle();

    expect(state.comments().items[0].body).toBe('Revised.');
    expect(state.comments().items[0].isEdited).toBe(true);
  });

  it('removes a deleted comment and keeps totals truthful', async () => {
    await openTask();

    void state.deleteComment('comment-1');
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/comments/comment-1')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(state.comments().items).toHaveLength(0);
    expect(state.comments().totalCount).toBe(24);
  });
});
