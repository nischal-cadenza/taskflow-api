import { Directive, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'md' | 'sm';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-strong',
  ghost: 'border border-line-strong bg-surface text-ink hover:bg-sunken',
  danger: 'bg-danger text-white hover:opacity-90',
  subtle: 'bg-transparent text-ink-muted hover:bg-sunken hover:text-ink',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'h-10 px-4 text-sm',
  sm: 'h-8 px-3 text-sm',
};

/**
 * Token-styled button behavior for NATIVE button/anchor elements
 * (Constitution XI: semantic HTML first — never a fake clickable div).
 */
@Directive({
  selector: 'button[appButton], a[appButton]',
  host: { '[class]': 'classes()' },
})
export class ButtonDirective {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');

  protected readonly classes = computed(() =>
    [
      'app-btn',
      `app-btn--${this.variant()}`,
      `app-btn--${this.size()}`,
      'inline-flex cursor-pointer select-none items-center justify-center gap-2',
      'rounded-ctl font-medium no-underline transition-colors',
      'disabled:pointer-events-none disabled:opacity-50',
      VARIANT_CLASSES[this.variant()],
      SIZE_CLASSES[this.size()],
    ].join(' '),
  );
}
