import { Component, inject, signal } from '@angular/core';

import type { TaskItemStatus } from '../../api/models/task-item-status';
import { BadgeComponent } from '../../shared/ui/badge';
import { ButtonDirective } from '../../shared/ui/button';
import { SkeletonComponent } from '../../shared/ui/skeleton';
import { TaskCard } from './task-card';
import { BOARD_STATUSES, WorkspaceState } from './workspace-state';

const EMPTY_HINTS: Record<TaskItemStatus, string> = {
  'To Do': 'Nothing to do here',
  'In Progress': 'Nothing in progress',
  'In Review': 'Nothing in review',
  Done: 'Nothing done yet',
};

/**
 * The four-column board. On narrow screens it becomes a single full-width
 * column with tab navigation (spec clarification / FR-030); `md:` restores
 * the four-across grid.
 */
@Component({
  selector: 'app-board',
  imports: [BadgeComponent, ButtonDirective, SkeletonComponent, TaskCard],
  template: `
    <div
      data-testid="board-tabs"
      role="tablist"
      aria-label="Status columns"
      class="mb-3 grid grid-cols-4 gap-1 rounded-ctl bg-sunken p-1 md:hidden"
    >
      @for (status of statuses; track status) {
        <button
          type="button"
          role="tab"
          data-testid="board-tab"
          [attr.aria-selected]="mobileColumn() === status"
          class="cursor-pointer rounded-ctl px-1 py-1.5 text-[11px] font-medium transition-colors"
          [class.bg-surface]="mobileColumn() === status"
          [class.text-ink]="mobileColumn() === status"
          [class.shadow-raise]="mobileColumn() === status"
          [class.text-ink-muted]="mobileColumn() !== status"
          (click)="mobileColumn.set(status)"
        >
          {{ status }}
        </button>
      }
    </div>

    <div class="md:grid md:grid-cols-4 md:gap-3">
      @for (status of statuses; track status) {
        <section
          data-testid="board-column"
          class="min-w-0 md:block"
          [class.hidden]="mobileColumn() !== status"
          [attr.aria-label]="status"
        >
          <div class="flex h-full flex-col rounded-card bg-sunken/70 p-2">
            <header class="mb-2 flex items-center justify-between gap-2 px-1">
              <h2 class="text-sm font-semibold text-ink">{{ status }}</h2>
              <app-badge data-testid="column-count">{{
                state.columns()[status].totalCount
              }}</app-badge>
            </header>

            @switch (state.columns()[status].status) {
              @case ('loading') {
                <div class="flex flex-col gap-2">
                  <app-skeleton class="h-24" />
                  <app-skeleton class="h-24" />
                </div>
              }
              @case ('error') {
                <div class="rounded-card border border-danger/30 bg-danger-soft p-3 text-center">
                  <p class="text-xs text-danger">{{ state.columns()[status].problem?.title }}</p>
                  <button
                    appButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    class="mt-2"
                    (click)="retryColumn(status)"
                  >
                    Try again
                  </button>
                </div>
              }
              @default {
                @if (state.columns()[status].items.length === 0) {
                  <p
                    class="rounded-card border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-faint"
                  >
                    {{ emptyHints[status] }}
                  </p>
                } @else {
                  <ul class="flex flex-col gap-2">
                    @for (item of state.columns()[status].items; track item.id) {
                      <li><app-task-card [task]="item" /></li>
                    }
                  </ul>
                }
              }
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class Board {
  protected readonly state = inject(WorkspaceState);
  protected readonly statuses = BOARD_STATUSES;
  protected readonly emptyHints = EMPTY_HINTS;
  protected readonly mobileColumn = signal<TaskItemStatus>('To Do');

  protected retryColumn(status: TaskItemStatus): void {
    void this.state.loadColumn(status);
  }
}
