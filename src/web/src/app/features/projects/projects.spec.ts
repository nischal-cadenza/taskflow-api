import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { provideRouter } from '@angular/router';
import { demoSummary, pagedProjects, project, settle } from '../../testing/fixtures';
import { Projects } from './projects';

describe('Projects overview', () => {
  let controller: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Projects],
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

  const expectLoad = () => controller.expectOne((r) => r.url === '/api/v1/projects');

  it('shows loading placeholders, then project cards with name, description, and owner', async () => {
    const fixture = TestBed.createComponent(Projects);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelectorAll('app-skeleton').length).toBeGreaterThan(0);

    expectLoad().flush(
      pagedProjects([
        project(),
        project({
          id: 'project-2',
          name: 'Website Refresh',
          description: null as unknown as string,
          owner: { ...demoSummary, displayName: 'Taylor Reed' },
        }),
      ]),
    );
    await settle();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const cards = element.querySelectorAll('a[data-testid="project-card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Interview Demo');
    expect(cards[0].textContent).toContain('Live walkthrough project');
    expect(cards[0].textContent).toContain('Demo Driver');
    expect(cards[0].getAttribute('href')).toBe('/projects/project-1');
    expect(cards[1].textContent).toContain('Taylor Reed');
  });

  it('shows a designed empty state when the user has no projects', async () => {
    const fixture = TestBed.createComponent(Projects);
    await fixture.whenStable();

    expectLoad().flush(pagedProjects([]));
    await settle();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('app-empty-state')?.textContent).toMatch(
      /no projects/i,
    );
  });

  it('shows a retryable error state when loading fails, and retry recovers', async () => {
    const fixture = TestBed.createComponent(Projects);
    await fixture.whenStable();

    expectLoad().flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toMatch(/went wrong/i);
    const retry = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.match(/try again/i),
    );
    expect(retry).toBeDefined();

    retry!.click();
    await settle();

    expectLoad().flush(pagedProjects([project()]));
    await settle();
    await fixture.whenStable();

    expect(element.textContent).toContain('Interview Demo');
  });
});
