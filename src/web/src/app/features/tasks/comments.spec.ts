import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { SessionStore } from '../../platform/auth/session-store';
import { demoAuth, comment, paged, settle } from '../../testing/fixtures';
import { Comments } from './comments';
import { TaskDetailState } from './task-detail-state';

const otherAuthor = { id: 'user-2', displayName: 'Taylor Reed', email: 'taylor@taskflow.local' };

describe('Comments section', () => {
  let controller: HttpTestingController;
  let detail: TaskDetailState;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Comments],
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    detail = TestBed.inject(TaskDetailState);
    TestBed.inject(SessionStore).start(demoAuth); // signed in as Demo Driver (user-1, Member)
  });

  afterEach(() => controller.verify());

  const seedThread = async (
    items = [
      comment(),
      comment({ id: 'comment-2', author: otherAuthor, body: 'From Taylor', isEdited: true }),
    ],
  ) => {
    detail.open('task-1');
    await settle();
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-1').flush({});
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments')
      .flush(paged(items, { totalCount: items.length }));
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-1/activity').flush(paged([]));
    await settle();
  };

  const create = async () => {
    const fixture = TestBed.createComponent(Comments);
    await fixture.whenStable();
    return fixture;
  };

  it('renders the thread oldest-first with authors, times, and edited markers', async () => {
    await seedThread();
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const items = element.querySelectorAll('[data-testid="comment"]');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Demo Driver');
    expect(items[0].textContent).toContain('Looks good to me.');
    expect(items[0].textContent).not.toContain('Edited');
    expect(items[1].textContent).toContain('Taylor Reed');
    expect(items[1].textContent).toContain('Edited');
  });

  it('adds a comment through the form and blocks empty submissions', async () => {
    await seedThread([comment()]);
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const submit = element.querySelector('form button[type="submit"]') as HTMLButtonElement;
    submit.click();
    await fixture.whenStable();
    expect(element.textContent).toMatch(/comment can.t be empty/i);
    controller.expectNone((r) => r.method === 'POST');

    const textarea = element.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Ship it!';
    textarea.dispatchEvent(new Event('input'));
    submit.click();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments' && r.method === 'POST')
      .flush(comment({ id: 'comment-9', body: 'Ship it!' }), {
        status: 201,
        statusText: 'Created',
      });
    await settle();
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-testid="comment"]')).toHaveLength(2);
    expect(textarea.value).toBe(''); // cleared after a successful post
  });

  it('offers edit only on own comments; owners and admins can delete others', async () => {
    await seedThread();
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const [mine, theirs] = Array.from(element.querySelectorAll('[data-testid="comment"]'));
    expect(mine.querySelector('[data-testid="comment-edit"]')).not.toBeNull();
    expect(theirs.querySelector('[data-testid="comment-edit"]')).toBeNull();

    // Plain member: may delete own, not another's (FR-023).
    expect(mine.querySelector('[data-testid="comment-delete"]')).not.toBeNull();
    expect(theirs.querySelector('[data-testid="comment-delete"]')).toBeNull();

    // Project owner may delete anyone's comment (owner identity flows in as input).
    fixture.componentRef.setInput('ownerId', 'user-1');
    await fixture.whenStable();
    const rows = element.querySelectorAll('[data-testid="comment"]');
    expect(rows[1].querySelector('[data-testid="comment-delete"]')).not.toBeNull();
  });

  it('edits an own comment inline', async () => {
    await seedThread([comment()]);
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('[data-testid="comment-edit"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    const editArea = element.querySelector(
      '[data-testid="comment"] textarea',
    ) as HTMLTextAreaElement;
    editArea.value = 'Revised remark';
    editArea.dispatchEvent(new Event('input'));
    (element.querySelector('[data-testid="comment-save"]') as HTMLButtonElement).click();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/comments/comment-1')
      .flush(comment({ body: 'Revised remark', isEdited: true }));
    await settle();
    await fixture.whenStable();

    expect(element.textContent).toContain('Revised remark');
    expect(element.textContent).toContain('Edited');
  });

  it('keeps the draft and explains when posting fails (US5-4)', async () => {
    await seedThread([comment()]);
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    const textarea = element.querySelector('#new-comment') as HTMLTextAreaElement;
    textarea.value = 'Precious unsent words';
    textarea.dispatchEvent(new Event('input'));
    (element.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments' && r.method === 'POST')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    await fixture.whenStable();

    expect(textarea.value).toBe('Precious unsent words');
    expect(element.textContent).toMatch(/your text is still here/i);
  });

  it('shows a designed empty state for a comment-less task', async () => {
    await seedThread([]);
    const fixture = await create();
    expect((fixture.nativeElement as HTMLElement).textContent).toMatch(/no comments yet/i);
  });
});
