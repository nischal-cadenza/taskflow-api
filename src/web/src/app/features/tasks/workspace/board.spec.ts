import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { provideRouter } from '@angular/router';
import { demoSummary, label, pagedTasks, project, settle, task } from '../../../testing/fixtures';
import { Board } from './board';
import { BOARD_STATUSES, WorkspaceState } from './workspace-state';

describe('Board', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Board],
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

  const openSeededProject = async () => {
    const state = TestBed.inject(WorkspaceState);
    state.openProject('project-1');
    await settle();

    controller.expectOne((r) => r.url === '/api/v1/projects/project-1').flush(project());

    const byStatus = {
      'To Do': [
        task({
          id: 't1',
          title: 'Fix invoice export',
          priority: 'High',
          dueDate: '2026-07-20',
          isOverdue: true,
          assignee: null,
          labels: [
            label({ id: 'l1', name: 'bug' }),
            label({ id: 'l2', name: 'finance' }),
            label({ id: 'l3', name: 'urgent' }),
            label({ id: 'l4', name: 'q3' }),
            label({ id: 'l5', name: 'billing' }),
          ],
        }),
      ],
      'In Progress': [
        task({
          id: 't2',
          title: 'Design empty states',
          status: 'In Progress',
          assignee: demoSummary,
        }),
      ],
      'In Review': [],
      Done: [task({ id: 't3', title: 'Ship CI', status: 'Done' })],
    } as const;

    for (const status of BOARD_STATUSES) {
      controller
        .expectOne(
          (r) => r.url === '/api/v1/projects/project-1/tasks' && r.params.get('Status') === status,
        )
        .flush(pagedTasks([...byStatus[status]], { totalCount: byStatus[status].length }));
    }
    await settle();
    return state;
  };

  it('renders exactly four status columns with truthful counts and full card facts', async () => {
    await openSeededProject();
    const fixture = TestBed.createComponent(Board);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const columns = element.querySelectorAll('[data-testid="board-column"]');
    expect(columns).toHaveLength(4);
    expect(columns[0].textContent).toContain('To Do');
    expect(columns[0].querySelector('[data-testid="column-count"]')?.textContent).toContain('1');

    const card = columns[0].querySelector('[data-testid="task-card"]') as HTMLElement;
    expect(card.textContent).toContain('Fix invoice export');
    expect(card.textContent).toContain('High');
    expect(card.textContent).toContain('Overdue');
    expect(card.textContent).toContain('Unassigned');

    // Label overflow: three chips plus "+2" (FR-009).
    expect(card.textContent).toContain('bug');
    expect(card.textContent).toContain('+2');
    expect(card.textContent).not.toContain('billing');

    // An empty column presents a designed empty hint, not a blank hole.
    const reviewColumn = columns[2];
    expect(reviewColumn.textContent?.toLowerCase()).toContain('nothing in review');
  });

  it('offers a single-column tabbed presentation for narrow screens', async () => {
    await openSeededProject();
    const fixture = TestBed.createComponent(Board);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const tabs = element.querySelectorAll('[data-testid="board-tab"]');
    expect(tabs).toHaveLength(4);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    const columns = element.querySelectorAll('[data-testid="board-column"]');
    // Mobile: only the active column is visible; md:block restores all four.
    expect(columns[0].className).not.toContain('hidden');
    expect(columns[1].className).toContain('hidden');
    expect(columns[1].className).toContain('md:block');

    (tabs[1] as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(element.querySelectorAll('[data-testid="board-column"]')[1].className).not.toContain(
      'hidden',
    );
    expect(element.querySelectorAll('[data-testid="board-column"]')[0].className).toContain(
      'hidden',
    );
  });
});
