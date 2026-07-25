import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ButtonDirective } from './button';

@Component({
  imports: [ButtonDirective],
  template: `
    <button appButton type="button">Save</button>
    <button appButton variant="danger" size="sm" type="button">Delete</button>
    <a appButton variant="ghost" href="#x">Open</a>
  `,
})
class Host {}

describe('ButtonDirective', () => {
  it('applies token-driven styling with a marker class per variant', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const [primary, danger] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    expect(primary.className).toContain('app-btn');
    expect(primary.className).toContain('app-btn--primary');
    expect(danger.className).toContain('app-btn--danger');
    expect(danger.className).toContain('app-btn--sm');
    expect(link.className).toContain('app-btn--ghost');
  });
});
