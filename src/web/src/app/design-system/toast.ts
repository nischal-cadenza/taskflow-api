import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, Injectable, inject, signal } from '@angular/core';
import { ButtonDirective } from './button';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'danger' | 'ok';
  action?: ToastAction;
}

/**
 * Transient notices (save failures with retry, undo-less confirmations).
 * Every toast is also announced politely to assistive technology.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly announcer = inject(LiveAnnouncer);
  private nextId = 1;

  readonly toasts = signal<Toast[]>([]);

  show(
    text: string,
    options: { tone?: Toast['tone']; action?: ToastAction; durationMs?: number } = {},
  ): void {
    const toast: Toast = {
      id: this.nextId++,
      text,
      tone: options.tone ?? 'info',
      action: options.action,
    };
    this.toasts.update((list) => [...list, toast]);
    void this.announcer.announce(text, 'polite');

    const duration = options.durationMs ?? (options.action ? 8000 : 4500);
    setTimeout(() => this.dismiss(toast.id), duration);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((toast) => toast.id !== id));
  }
}

const TONE_DOT: Record<Toast['tone'], string> = {
  info: 'bg-info',
  danger: 'bg-danger',
  ok: 'bg-ok',
};

@Component({
  selector: 'app-toast-outlet',
  imports: [ButtonDirective],
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      @for (toast of service.toasts(); track toast.id) {
        <div
          role="status"
          class="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card bg-ink px-4 py-2.5 text-sm text-white shadow-pop"
        >
          <span
            class="size-2 shrink-0 rounded-pill {{ toneDot[toast.tone] }}"
            aria-hidden="true"
          ></span>
          <p class="flex-1">{{ toast.text }}</p>
          @if (toast.action; as action) {
            <button
              type="button"
              class="cursor-pointer rounded-ctl px-2 py-1 text-xs font-semibold text-white underline underline-offset-2 hover:no-underline"
              (click)="action.run(); service.dismiss(toast.id)"
            >
              {{ action.label }}
            </button>
          }
          <button
            appButton
            variant="subtle"
            size="sm"
            type="button"
            class="!h-6 !px-1.5 !text-white"
            aria-label="Dismiss notification"
            (click)="service.dismiss(toast.id)"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastOutletComponent {
  protected readonly service = inject(ToastService);
  protected readonly toneDot = TONE_DOT;
}
