import { Component, computed, input } from '@angular/core';

export type AvatarSize = 'sm' | 'md';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'size-5 text-[10px]',
  md: 'size-8 text-xs',
};

/**
 * Decorative initials bubble for a person. Purely visual: the name itself is
 * always rendered next to it, so this is hidden from assistive technology.
 */
@Component({
  selector: 'app-avatar',
  template: '{{ initials() }}',
  host: { '[class]': 'classes()', 'aria-hidden': 'true' },
})
export class AvatarComponent {
  readonly name = input.required<string>();
  readonly size = input<AvatarSize>('sm');

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(''),
  );

  protected readonly classes = computed(() =>
    [
      'app-avatar',
      'grid place-items-center rounded-pill bg-accent-soft font-semibold text-accent-strong',
      SIZE_CLASSES[this.size()],
    ].join(' '),
  );
}
