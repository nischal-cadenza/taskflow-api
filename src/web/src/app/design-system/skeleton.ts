import { Component } from '@angular/core';

/**
 * Purposeful loading placeholder (FR-029). Purely decorative: hidden from
 * assistive technology; the pulse honors the global reduced-motion rule.
 * Consumers add sizing utilities (`class="h-4 w-32"`).
 */
@Component({
  selector: 'app-skeleton',
  template: '',
  host: {
    class: 'app-skeleton block animate-pulse rounded-ctl bg-sunken',
    'aria-hidden': 'true',
  },
})
export class SkeletonComponent {}
