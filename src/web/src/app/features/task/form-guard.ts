import type { CanDeactivateFn } from '@angular/router';

/** Implemented by form pages that must confirm before discarding input. */
export interface ConfirmsDiscard {
  confirmDiscard(): boolean | Promise<boolean>;
}

/** FR-021: abandoning a form with unsaved changes requires a confirmation. */
export const unsavedChangesGuard: CanDeactivateFn<ConfirmsDiscard> = (component) =>
  component.confirmDiscard();
