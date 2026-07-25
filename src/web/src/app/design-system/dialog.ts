import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ButtonDirective } from './button';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [ButtonDirective],
  template: `
    <div class="w-[min(92vw,26rem)] rounded-card bg-surface p-5 shadow-pop">
      <h2 id="confirm-title" class="text-base font-semibold text-ink">{{ data.title }}</h2>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted">{{ data.message }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <button
          appButton
          variant="ghost"
          size="sm"
          type="button"
          data-testid="confirm-cancel"
          (click)="ref.close(false)"
        >
          {{ data.cancelLabel ?? 'Cancel' }}
        </button>
        <button
          appButton
          [variant]="data.tone === 'danger' ? 'danger' : 'primary'"
          size="sm"
          type="button"
          data-testid="confirm-accept"
          (click)="ref.close(true)"
        >
          {{ data.confirmLabel ?? 'Confirm' }}
        </button>
      </div>
    </div>
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

/**
 * Confirmation gate for every destructive act (FR-021/FR-023). CDK Dialog
 * provides the focus trap and Escape handling; closing any way but the
 * confirm button answers "no".
 */
@Injectable({ providedIn: 'root' })
export class AppDialog {
  private readonly dialog = inject(Dialog);

  async confirm(options: ConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<boolean>(ConfirmDialogComponent, {
      data: options,
      ariaLabelledBy: 'confirm-title',
      backdropClass: 'app-backdrop',
    });
    const result = await firstValueFrom(ref.closed, { defaultValue: false });
    return result === true;
  }
}
