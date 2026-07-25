import { Component, inject } from '@angular/core';

import { WorkspaceState } from './workspace-state';

@Component({
  selector: 'app-view-toggle',
  template: `
    <div
      role="group"
      aria-label="Task view"
      class="inline-flex rounded-ctl border border-line bg-surface p-0.5"
    >
      <button
        type="button"
        data-testid="view-board"
        [attr.aria-pressed]="state.view() === 'board'"
        class="cursor-pointer rounded-[calc(var(--radius-ctl)-2px)] px-3 py-1 text-xs font-medium transition-colors"
        [class.bg-accent-soft]="state.view() === 'board'"
        [class.text-accent-strong]="state.view() === 'board'"
        [class.text-ink-muted]="state.view() !== 'board'"
        (click)="state.setView('board')"
      >
        Board
      </button>
      <button
        type="button"
        data-testid="view-list"
        [attr.aria-pressed]="state.view() === 'list'"
        class="cursor-pointer rounded-[calc(var(--radius-ctl)-2px)] px-3 py-1 text-xs font-medium transition-colors"
        [class.bg-accent-soft]="state.view() === 'list'"
        [class.text-accent-strong]="state.view() === 'list'"
        [class.text-ink-muted]="state.view() !== 'list'"
        (click)="state.setView('list')"
      >
        List
      </button>
    </div>
  `,
})
export class ViewToggle {
  protected readonly state = inject(WorkspaceState);
}
