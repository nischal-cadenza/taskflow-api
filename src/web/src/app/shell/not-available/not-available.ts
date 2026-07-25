import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '../../design-system/button';

/**
 * The single "not available" treatment (FR-028): missing and inaccessible are
 * indistinguishable here by design — the copy never mentions existence or
 * permissions.
 */
@Component({
  selector: 'app-not-available',
  imports: [RouterLink, ButtonDirective],
  template: `
    <section class="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <svg
        class="size-12 text-ink-faint"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9.5 9.6 11l-1.4 5 5.4-1.5 1.4-5Z" stroke-linejoin="round" />
      </svg>
      <h1 class="text-xl font-semibold text-ink">This page isn't available</h1>
      <p class="text-sm leading-relaxed text-ink-muted">
        The address may be wrong, or this item may no longer be here. Head back to your projects to
        keep working.
      </p>
      <a appButton routerLink="/projects">Go to projects</a>
    </section>
  `,
})
export class NotAvailableComponent {}
