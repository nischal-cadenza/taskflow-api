import { OverlayContainer } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { AppDialog } from './dialog';

describe('AppDialog.confirm', () => {
  let dialog: AppDialog;
  let overlay: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    dialog = TestBed.inject(AppDialog);
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });

  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('resolves true when the user confirms', async () => {
    const decision = dialog.confirm({
      title: 'Delete task?',
      message: '"Walk through architecture" will be permanently deleted.',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    await flush();

    expect(overlay.textContent).toContain('Delete task?');
    expect(overlay.textContent).toContain('permanently deleted');

    (overlay.querySelector('[data-testid="confirm-accept"]') as HTMLButtonElement).click();
    await expect(decision).resolves.toBe(true);
  });

  it('resolves false when the user cancels', async () => {
    const decision = dialog.confirm({
      title: 'Discard changes?',
      message: 'Unsaved input will be lost.',
    });
    await flush();

    (overlay.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click();
    await expect(decision).resolves.toBe(false);
  });

  it('labels the dialog for assistive technology', async () => {
    const decision = dialog.confirm({
      title: 'Sign out?',
      message: 'You can sign back in anytime.',
    });
    await flush();

    const container = overlay.querySelector('[role="dialog"], [role="alertdialog"]');
    expect(container).not.toBeNull();
    expect(container!.getAttribute('aria-labelledby')).toBeTruthy();

    (overlay.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click();
    await decision;
  });
});
