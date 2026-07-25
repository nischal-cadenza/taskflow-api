import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BadgeComponent } from './badge';

@Component({
  imports: [BadgeComponent],
  template: `
    <app-badge>Default</app-badge>
    <app-badge tone="warn">High</app-badge>
    <app-badge tone="danger">Overdue</app-badge>
  `,
})
class Host {}

describe('BadgeComponent', () => {
  it('renders projected content with a tone marker class', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const badges = Array.from(fixture.nativeElement.querySelectorAll('app-badge')) as HTMLElement[];

    expect(badges[0].textContent).toContain('Default');
    expect(badges[0].className).toContain('app-badge--neutral');
    expect(badges[1].className).toContain('app-badge--warn');
    expect(badges[2].className).toContain('app-badge--danger');
  });
});
