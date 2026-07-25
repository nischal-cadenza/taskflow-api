import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDropList, CdkDropListGroup, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { Component, inject, signal } from '@angular/core';

import type { TaskDto } from '../../../platform/api/generated/models/task-dto';
import type { TaskItemStatus } from '../../../platform/api/generated/models/task-item-status';
import { BadgeComponent } from '../../../design-system/badge';
import { ButtonDirective } from '../../../design-system/button';
import { SkeletonComponent } from '../../../design-system/skeleton';
import { hasMore } from '../../../platform/state/async-state';
import { TaskCard } from './task-card';
import { WorkspaceState } from './workspace-state';

const EMPTY_HINTS: Record<TaskItemStatus, string> = {
  'To Do': 'Nothing to do here',
  'In Progress': 'Nothing in progress',
  'In Review': 'Nothing in review',
  Done: 'Nothing done yet',
};

/**
 * The status board: drag between columns (with a keyboard-equivalent menu on
 * every card), truthful counts, per-column load-more. On narrow screens it
 * becomes a single full-width column with tab navigation; while a status
 * filter is active it collapses to the matching column (clarification).
 */
@Component({
  selector: 'app-board',
  imports: [
    BadgeComponent,
    ButtonDirective,
    SkeletonComponent,
    TaskCard,
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
  ],
  template: `
    @if (state.visibleStatuses().length > 1) {
      <div
        data-testid="board-tabs"
        role="tablist"
        aria-label="Status columns"
        class="mb-3 grid grid-cols-4 gap-1 rounded-ctl bg-sunken p-1 md:hidden"
      >
        @for (status of state.visibleStatuses(); track status) {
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
    }

    <div
      cdkDropListGroup
      class="md:grid md:gap-3"
      [class.md:grid-cols-4]="state.visibleStatuses().length > 1"
    >
      @for (status of state.visibleStatuses(); track status) {
        <section
          data-testid="board-column"
          class="min-w-0 md:block"
          [class.hidden]="state.visibleStatuses().length > 1 && mobileColumn() !== status"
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
                <ul
                  cdkDropList
                  [cdkDropListData]="status"
                  (cdkDropListDropped)="onDrop($event)"
                  class="flex min-h-24 flex-1 flex-col gap-2"
                >
                  @for (item of state.columns()[status].items; track item.id) {
                    <li cdkDrag [cdkDragData]="item" class="cursor-grab active:cursor-grabbing">
                      <app-task-card [task]="item" (moved)="move(item, $event)" />
                    </li>
                  } @empty {
                    <li
                      class="rounded-card border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-faint"
                    >
                      {{ emptyHints[status] }}
                    </li>
                  }
                </ul>
                @if (canLoadMore(status)) {
                  <button
                    appButton
                    variant="subtle"
                    size="sm"
                    type="button"
                    class="mt-2"
                    (click)="loadMore(status)"
                  >
                    Load more ({{ state.columns()[status].items.length }} of
                    {{ state.columns()[status].totalCount }})
                  </button>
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
  private readonly announcer = inject(LiveAnnouncer);

  protected readonly emptyHints = EMPTY_HINTS;
  protected readonly mobileColumn = signal<TaskItemStatus>('To Do');

  protected retryColumn(status: TaskItemStatus): void {
    void this.state.loadColumn(status);
  }

  protected canLoadMore(status: TaskItemStatus): boolean {
    return hasMore(this.state.columns()[status]);
  }

  protected loadMore(status: TaskItemStatus): void {
    void this.state.loadColumn(status, this.state.columns()[status].page + 1);
  }

  protected move(task: TaskDto, to: TaskItemStatus): void {
    void this.state.moveTask(task, to);
    void this.announcer.announce(`"${task.title}" moved to ${to}.`, 'polite');
  }

  protected onDrop(event: CdkDragDrop<TaskItemStatus>): void {
    if (event.previousContainer === event.container) return; // No in-column ordering.
    const task = event.item.data as TaskDto;
    this.move(task, event.container.data);
  }
}
