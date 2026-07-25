import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SkeletonComponent } from './skeleton';

@Component({
  imports: [SkeletonComponent],
  template: `<app-skeleton class="h-4 w-32" />`,
})
class Host {}

describe('SkeletonComponent', () => {
  it('is a purely decorative placeholder hidden from assistive tech', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const skeleton = fixture.nativeElement.querySelector('app-skeleton') as HTMLElement;
    expect(skeleton.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton.className).toContain('app-skeleton');
  });
});
