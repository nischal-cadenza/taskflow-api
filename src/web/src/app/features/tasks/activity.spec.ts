import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { activityEntry, comment, paged, settle } from '../../testing/fixtures';
import { Activity } from './activity';
import { TaskDetailState } from './task-detail-state';

describe('Activity section', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Activity],
      providers: [provideApiConfiguration(''), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('renders each audit entry type chronologically, read-only, with load-more', async () => {
    const detail = TestBed.inject(TaskDetailState);
    detail.open('task-1');
    await settle();
    controller.expectOne((r) => r.url === '/api/v1/tasks/task-1').flush({});
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/comments')
      .flush(paged([comment()]));
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/activity')
      .flush(
        paged(
          [
            activityEntry({ id: 'a1', type: 'Created', occurredAtUtc: '2026-07-01T09:00:00Z' }),
            activityEntry({
              id: 'a2',
              type: 'FieldChanged',
              field: 'Status',
              oldValue: 'To Do',
              newValue: 'In Progress',
              occurredAtUtc: '2026-07-02T09:00:00Z',
            }),
            activityEntry({
              id: 'a3',
              type: 'LabelAdded',
              newValue: 'bug',
              occurredAtUtc: '2026-07-03T09:00:00Z',
            }),
            activityEntry({
              id: 'a4',
              type: 'LabelRemoved',
              oldValue: 'docs',
              occurredAtUtc: '2026-07-04T09:00:00Z',
            }),
          ],
          { totalCount: 12, totalPages: 3 },
        ),
      );
    await settle();

    const fixture = TestBed.createComponent(Activity);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const entries = element.querySelectorAll('[data-testid="activity-entry"]');
    expect(entries).toHaveLength(4);
    expect(entries[0].textContent).toMatch(/created/i);
    expect(entries[1].textContent).toContain('Status');
    expect(entries[1].textContent).toContain('To Do');
    expect(entries[1].textContent).toContain('In Progress');
    expect(entries[2].textContent).toMatch(/added label/i);
    expect(entries[2].textContent).toContain('bug');
    expect(entries[3].textContent).toMatch(/removed label/i);
    expect(entries[3].textContent).toContain('docs');
    // Every entry names its actor.
    expect(entries[1].textContent).toContain('Demo Driver');

    // Read-only: no buttons inside entries.
    expect(element.querySelectorAll('[data-testid="activity-entry"] button')).toHaveLength(0);

    // Load-more appends older pages (FR-025).
    const loadMore = element.querySelector(
      '[data-testid="activity-load-more"]',
    ) as HTMLButtonElement;
    expect(loadMore).not.toBeNull();
    loadMore.click();
    await settle();
    controller
      .expectOne((r) => r.url === '/api/v1/tasks/task-1/activity' && r.params.get('page') === '2')
      .flush(
        paged([activityEntry({ id: 'a5', type: 'Created' })], {
          page: 2,
          totalCount: 12,
          totalPages: 3,
        }),
      );
    await settle();
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-testid="activity-entry"]')).toHaveLength(5);
  });
});
