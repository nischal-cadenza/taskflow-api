import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../api/api-configuration';
import { activityEntry, comment, label, paged, settle, task } from '../../testing/fixtures';
import { TaskDetail } from './task-detail';

describe('TaskDetail panel', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TaskDetail],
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

  const create = async (taskOverrides: Parameters<typeof task>[0] = {}) => {
    const fixture = TestBed.createComponent(TaskDetail);
    fixture.componentRef.setInput('taskId', 'task-1');
    fixture.componentRef.setInput('projectId', 'project-1');
    await fixture.whenStable();
    await settle();
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-1').flush(task(taskOverrides));
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments')
      .flush(paged([comment()]));
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/activity')
      .flush(paged([activityEntry()]));
    await settle();
    await fixture.whenStable();
    return fixture;
  };

  it('presents every field of a fully populated task in a labelled dialog', async () => {
    const fixture = await create({
      labels: [label(), label({ id: 'l2', name: 'feature', color: null })],
      isOverdue: true,
    });
    const element = fixture.nativeElement as HTMLElement;

    const dialog = element.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.getAttribute('aria-modal')).toBe('true');
    expect(dialog!.getAttribute('aria-labelledby')).toBeTruthy();

    const text = element.textContent as string;
    expect(text).toContain('Walk through architecture');
    expect(text).toContain('Show the modular monolith');
    expect(text).toContain('Medium');
    expect(text).toContain('Demo Driver');
    expect(text).toContain('Overdue');
    expect(text).toContain('bug');
    expect(text).toContain('feature');
  });

  it('presents absent values deliberately (FR-022)', async () => {
    const fixture = await create({
      description: null,
      assignee: null,
      dueDate: null,
      isOverdue: false,
      labels: [],
    });
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('No description');
    expect(text).toContain('Unassigned');
    expect(text).toContain('No due date');
  });

  it('closes back to the workspace on Escape', async () => {
    const fixture = await create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    (fixture.nativeElement as HTMLElement)
      .querySelector('[role="dialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/projects', 'project-1']);
  });

  it('shows the not-available treatment when the task is missing or concealed', async () => {
    const fixture = TestBed.createComponent(TaskDetail);
    fixture.componentRef.setInput('taskId', 'task-x');
    fixture.componentRef.setInput('projectId', 'project-1');
    await fixture.whenStable();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-x')
      .flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-x/comments').flush(paged([]));
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-x/activity').flush(paged([]));
    await settle();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent as string;
    expect(text).toMatch(/isn.t available/i);
    expect(text.toLowerCase()).not.toContain('exist');
  });
});
