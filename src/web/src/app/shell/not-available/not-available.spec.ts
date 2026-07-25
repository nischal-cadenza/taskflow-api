import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotAvailableComponent } from './not-available';

describe('NotAvailableComponent', () => {
  it('explains without revealing whether the item exists, and routes back to projects', async () => {
    await TestBed.configureTestingModule({
      imports: [NotAvailableComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(NotAvailableComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const heading = element.querySelector('h1');
    expect(heading?.textContent).toMatch(/isn.t available/i);

    // Concealment: no wording about existence or permission (FR-028).
    expect(element.textContent?.toLowerCase()).not.toContain('exist');
    expect(element.textContent?.toLowerCase()).not.toContain('permission');

    const link = element.querySelector('a[href="/projects"]');
    expect(link?.textContent).toMatch(/projects/i);
  });
});
