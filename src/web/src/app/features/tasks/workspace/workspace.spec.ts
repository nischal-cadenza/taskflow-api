import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../../platform/api/generated/api-configuration';
import { pagedTasks, settle } from '../../../testing/fixtures';
import { BOARD_STATUSES } from './workspace-state';
import { Workspace } from './workspace';

describe('Workspace resilience (US5)', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Workspace],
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

  const create = async (projectId: string) => {
    const fixture = TestBed.createComponent(Workspace);
    fixture.componentRef.setInput('projectId', projectId);
    await fixture.whenStable();
    await settle();
    return fixture;
  };

  const flushColumnsEmpty = () => {
    for (const status of BOARD_STATUSES) {
      controller
        .expectOne((r) => r.url.includes('/tasks') && r.params.get('Status') === status)
        .flush(pagedTasks([]));
    }
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/members')
      .flush({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1/labels')
      .flush({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
  };

  it('shows the concealment-preserving not-available treatment for a missing project (FR-028)', async () => {
    const fixture = await create('project-1');

    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1')
      .flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    flushColumnsEmpty();
    await settle();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent as string;
    expect(text).toMatch(/isn.t available/i);
    expect(text.toLowerCase()).not.toContain('exist');
    expect(text.toLowerCase()).not.toContain('permission');
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[href="/projects"]');
    expect(link).not.toBeNull();
  });

  it('keeps a retryable error panel for non-concealment failures', async () => {
    const fixture = await create('project-1');

    controller
      .expectOne((r) => r.url === '/api/v1/projects/project-1')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    flushColumnsEmpty();
    await settle();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toMatch(/couldn.t open this project/i);
    const retry = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.match(/try again/i),
    );
    expect(retry).toBeDefined();
  });
});
