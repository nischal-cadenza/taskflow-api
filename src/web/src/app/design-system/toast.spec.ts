import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast';

describe('ToastService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
  });

  afterEach(() => vi.useRealTimers());

  it('shows a toast, announces it to assistive tech, and auto-dismisses', () => {
    const service = TestBed.inject(ToastService);
    const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce');

    service.show('That change was not saved.', { tone: 'danger' });

    expect(service.toasts()).toHaveLength(1);
    expect(service.toasts()[0].text).toBe('That change was not saved.');
    expect(announce).toHaveBeenCalledWith('That change was not saved.', 'polite');

    vi.advanceTimersByTime(6000);
    expect(service.toasts()).toHaveLength(0);
  });

  it('supports an action and manual dismissal', () => {
    const service = TestBed.inject(ToastService);
    const retry = vi.fn();

    service.show('Could not move the task.', {
      tone: 'danger',
      action: { label: 'Retry', run: retry },
    });
    const toast = service.toasts()[0];
    expect(toast.action?.label).toBe('Retry');

    toast.action?.run();
    expect(retry).toHaveBeenCalled();

    service.dismiss(toast.id);
    expect(service.toasts()).toHaveLength(0);
  });
});
