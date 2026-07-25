import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state';

@Component({
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state title="No tasks match" description="Try removing a filter.">
      <button type="button">Clear filters</button>
    </app-empty-state>
  `,
})
class Host {}

describe('EmptyStateComponent', () => {
  it('renders the title, description, and projected action', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-empty-state h3')?.textContent).toContain('No tasks match');
    expect(element.textContent).toContain('Try removing a filter.');
    expect(element.querySelector('app-empty-state button')?.textContent).toContain('Clear filters');
  });
});
