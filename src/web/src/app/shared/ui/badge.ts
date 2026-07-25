import { Component, computed, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok' | 'accent';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-sunken text-ink-muted',
  info: 'bg-info-soft text-info',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  ok: 'bg-ok-soft text-ok',
  accent: 'bg-accent-soft text-accent-strong',
};

/** Small token-toned label: statuses, priorities, "edited", overdue, counts. */
@Component({
  selector: 'app-badge',
  template: `<ng-content />`,
  host: { '[class]': 'classes()' },
})
export class BadgeComponent {
  readonly tone = input<BadgeTone>('neutral');

  protected readonly classes = computed(() =>
    [
      'app-badge',
      `app-badge--${this.tone()}`,
      'inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-medium',
      TONE_CLASSES[this.tone()],
    ].join(' '),
  );
}
