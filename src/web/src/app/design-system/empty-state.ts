import { Component, input } from '@angular/core';

/**
 * Designed empty state (FR-029): explains the emptiness and hosts the natural
 * next action via projection. Visually distinct from error states — dashed
 * border, calm tones, no danger colors.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <div
      class="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-surface px-6 py-10 text-center"
    >
      <h3 class="text-sm font-semibold text-ink">{{ title() }}</h3>
      @if (description(); as text) {
        <p class="max-w-sm text-sm text-ink-muted">{{ text }}</p>
      }
      <div class="mt-2 flex items-center justify-center gap-2 empty:hidden">
        <ng-content />
      </div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
