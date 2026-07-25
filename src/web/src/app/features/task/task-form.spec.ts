import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { demoSummary, label, paged, settle, task } from '../../testing/fixtures';
import { WorkspaceState } from '../workspace/workspace-state';
import { TaskForm } from './task-form';

describe('TaskForm', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TaskForm],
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

  const flushPickers = () => {
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/members')
      .flush(
        paged([
          { user: demoSummary, addedAtUtc: '2026-06-01T00:00:00Z' },
          {
            user: { id: 'user-2', displayName: 'Taylor Reed', email: 'taylor@taskflow.local' },
            addedAtUtc: '2026-06-01T00:00:00Z',
          },
        ]),
      );
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/labels')
      .flush(paged([label(), label({ id: 'label-2', name: 'feature' })]));
  };

  const createFixture = async (taskId?: string) => {
    const fixture = TestBed.createComponent(TaskForm);
    fixture.componentRef.setInput('projectId', 'project-1');
    fixture.componentRef.setInput('taskId', taskId);
    await fixture.whenStable();
    await settle();
    flushPickers();
    if (taskId) {
      controller
        .expectOne((r) => r.url === `/api/v1/tasks/${taskId}`)
        .flush(
          task({
            id: taskId,
            title: 'Original title',
            description: 'Original description',
            dueDate: '2026-08-01',
            assignee: demoSummary,
            labels: [label()],
          }),
        );
    }
    await settle();
    await fixture.whenStable();
    return fixture;
  };

  const submit = (fixture: ComponentFixture<TaskForm>) => {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  };

  it('create mode: platform defaults are visible, pickers are project-scoped (FR-017/019)', async () => {
    const fixture = await createFixture();
    const element = fixture.nativeElement as HTMLElement;

    const status = element.querySelector('select[data-testid="form-status"]') as HTMLSelectElement;
    const priority = element.querySelector(
      'select[data-testid="form-priority"]',
    ) as HTMLSelectElement;
    expect(status.value).toBe('To Do');
    expect(priority.value).toBe('Medium');

    const assignee = element.querySelector(
      'select[data-testid="form-assignee"]',
    ) as HTMLSelectElement;
    expect(assignee.textContent).toContain('Taylor Reed');
    expect(element.textContent).toContain('feature'); // project label choices
  });

  it('create mode: blocks a missing title inline and sends only provided fields', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = await createFixture();
    const element = fixture.nativeElement as HTMLElement;

    submit(fixture);
    await fixture.whenStable();
    expect(element.textContent).toMatch(/title is required/i);
    controller.expectNone((r) => r.method === 'POST');

    const title = element.querySelector('input[data-testid="form-title"]') as HTMLInputElement;
    title.value = 'Prepare demo script';
    title.dispatchEvent(new Event('input'));
    submit(fixture);
    await settle();

    const request = controller.expectOne(
      (r) => r.url === '/api/v1/projects/project-1/tasks' && r.method === 'POST',
    );
    expect(request.request.body).toEqual({ title: 'Prepare demo script' });
    request.flush(task({ id: 'task-new', title: 'Prepare demo script' }), {
      status: 201,
      statusText: 'Created',
    });
    await settle();

    // The new task lands in its column without a refetch.
    const columns = TestBed.inject(WorkspaceState).columns();
    expect(columns['To Do'].items.some((item) => item.id === 'task-new')).toBe(true);
    expect(navigate).toHaveBeenCalled();
  });

  it('edit mode: prefills, saves only dirty fields, clears with explicit nulls (FR-018)', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = await createFixture('task-7');
    const element = fixture.nativeElement as HTMLElement;

    const title = element.querySelector('input[data-testid="form-title"]') as HTMLInputElement;
    expect(title.value).toBe('Original title');

    title.value = 'Sharper title';
    title.dispatchEvent(new Event('input'));

    const due = element.querySelector('input[data-testid="form-due"]') as HTMLInputElement;
    due.value = '';
    due.dispatchEvent(new Event('input'));

    const assignee = element.querySelector(
      'select[data-testid="form-assignee"]',
    ) as HTMLSelectElement;
    assignee.value = '';
    assignee.dispatchEvent(new Event('change'));

    submit(fixture);
    await settle();

    const patch = controller.expectOne((r) => r.url === '/api/v1/tasks/task-7');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({
      title: 'Sharper title',
      dueDate: null,
      assigneeId: null,
    });
    patch.flush(task({ id: 'task-7', title: 'Sharper title', dueDate: null, assignee: null }));
    await settle();
  });

  it('edit mode: label changes become attach/detach calls and a fresh task read (FR-019)', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = await createFixture('task-7');
    const element = fixture.nativeElement as HTMLElement;

    // Deselect "bug" (label-1, originally attached), select "feature" (label-2).
    const bug = element.querySelector(
      'input[data-testid="form-label-label-1"]',
    ) as HTMLInputElement;
    const feature = element.querySelector(
      'input[data-testid="form-label-label-2"]',
    ) as HTMLInputElement;
    expect(bug.checked).toBe(true);
    bug.click();
    feature.click();
    await fixture.whenStable();

    submit(fixture);
    await settle();

    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-7/labels/label-2' && r.method === 'PUT')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-7/labels/label-1' && r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-7' && r.method === 'GET')
      .flush(task({ id: 'task-7', labels: [label({ id: 'label-2', name: 'feature' })] }));
    await settle();
  });

  it('maps platform 400 field errors onto the offending controls, keeping input (FR-020)', async () => {
    const fixture = await createFixture('task-7');
    const element = fixture.nativeElement as HTMLElement;

    const title = element.querySelector('input[data-testid="form-title"]') as HTMLInputElement;
    title.value = 'x'.repeat(30);
    title.dispatchEvent(new Event('input'));
    submit(fixture);
    await settle();

    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-7')
      .flush(
        {
          title: 'Validation failed',
          errors: { title: ['Title must be between 1 and 200 characters.'] },
        },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();
    await fixture.whenStable();

    expect(element.textContent).toContain('Title must be between 1 and 200 characters.');
    expect(title.value).toBe('x'.repeat(30)); // input never lost (US5-4)
  });
});
