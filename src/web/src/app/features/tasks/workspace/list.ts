import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { TaskDto } from '../../../platform/api/generated/models/task-dto';
import type { TaskItemStatus } from '../../../platform/api/generated/models/task-item-status';
import { hasMore } from '../../../platform/state/async-state';
import { BadgeComponent } from '../../../design-system/badge';
import { ButtonDirective } from '../../../design-system/button';
import { EmptyStateComponent } from '../../../design-system/empty-state';
import { SkeletonComponent } from '../../../design-system/skeleton';
import { PRIORITY_TONE, STATUS_TONE } from './tones';
import { BOARD_STATUSES, WorkspaceState, type SortBy } from './workspace-state';

/** The organized-list alternative (FR-010) with server-side sorting. */
@Component({
  selector: 'app-list',
  imports: [
    DatePipe,
    RouterLink,
    BadgeComponent,
    ButtonDirective,
    EmptyStateComponent,
    SkeletonComponent,
  ],
  template: `
    @switch (state.list().status) {
      @case ('loading') {
        <div class="flex flex-col gap-2">
          <app-skeleton class="h-12" />
          <app-skeleton class="h-12" />
          <app-skeleton class="h-12" />
        </div>
      }
      @case ('error') {
        <div
          class="flex flex-col items-center gap-3 rounded-card border border-danger/30 bg-danger-soft px-6 py-8 text-center"
        >
          <p class="text-sm text-danger">{{ state.list().problem?.title }}</p>
          <button appButton variant="ghost" size="sm" type="button" (click)="retry()">
            Try again
          </button>
        </div>
      }
      @default {
        @if (state.list().items.length === 0) {
          @if (state.activeFilterCount() > 0) {
            <app-empty-state
              title="No tasks match"
              description="Nothing matches the current search and filters."
            >
              <button
                appButton
                variant="ghost"
                size="sm"
                type="button"
                (click)="state.clearFilters()"
              >
                Clear filters
              </button>
            </app-empty-state>
          } @else {
            <app-empty-state
              title="No tasks here yet"
              description="Tasks created in this project will show up in this list."
            />
          }
        } @else {
          <div class="overflow-x-auto rounded-card border border-line bg-surface">
            <table class="w-full min-w-160 border-collapse text-sm">
              <thead>
                <tr class="border-b border-line text-left text-xs text-ink-muted">
                  <th
                    scope="col"
                    class="px-3 py-2 font-medium"
                    [attr.aria-sort]="ariaSort('title')"
                  >
                    <button
                      type="button"
                      data-testid="sort-title"
                      class="cursor-pointer font-medium hover:text-ink"
                      (click)="toggleSort('title')"
                    >
                      Task {{ sortMarker('title') }}
                    </button>
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">Status</th>
                  <th
                    scope="col"
                    class="px-3 py-2 font-medium"
                    [attr.aria-sort]="ariaSort('priority')"
                  >
                    <button
                      type="button"
                      data-testid="sort-priority"
                      class="cursor-pointer font-medium hover:text-ink"
                      (click)="toggleSort('priority')"
                    >
                      Priority {{ sortMarker('priority') }}
                    </button>
                  </th>
                  <th
                    scope="col"
                    class="px-3 py-2 font-medium"
                    [attr.aria-sort]="ariaSort('dueDate')"
                  >
                    <button
                      type="button"
                      data-testid="sort-dueDate"
                      class="cursor-pointer font-medium hover:text-ink"
                      (click)="toggleSort('dueDate')"
                    >
                      Due {{ sortMarker('dueDate') }}
                    </button>
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">Assignee</th>
                  <th scope="col" class="px-3 py-2 font-medium">
                    <span class="sr-only">Move to status</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (item of state.list().items; track item.id) {
                  <tr data-testid="list-row" class="border-b border-line last:border-0">
                    <td class="px-3 py-2.5">
                      <a
                        [routerLink]="['/projects', item.projectId, 'tasks', item.id]"
                        class="font-medium text-ink hover:text-accent-strong"
                      >
                        {{ item.title }}
                      </a>
                    </td>
                    <td class="px-3 py-2.5">
                      <app-badge [tone]="statusTone[item.status]">{{ item.status }}</app-badge>
                    </td>
                    <td class="px-3 py-2.5">
                      <app-badge [tone]="priorityTone[item.priority]">{{
                        item.priority
                      }}</app-badge>
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap text-ink-muted">
                      @if (item.dueDate; as due) {
                        {{ due | date: 'MMM d' }}
                        @if (item.isOverdue) {
                          <app-badge tone="danger" class="ml-1">Overdue</app-badge>
                        }
                      } @else {
                        <span class="text-ink-faint">No due date</span>
                      }
                    </td>
                    <td class="px-3 py-2.5 text-ink-muted">
                      {{ item.assignee?.displayName ?? 'Unassigned' }}
                    </td>
                    <td class="px-3 py-2.5">
                      <label>
                        <span class="sr-only">Move "{{ item.title }}" to status</span>
                        <select
                          data-testid="status-menu"
                          [attr.aria-label]="'Move &quot;' + item.title + '&quot; to status'"
                          class="h-7 cursor-pointer rounded-ctl border border-line bg-surface text-xs text-ink-muted"
                          (change)="onMenuChange(item, $event)"
                        >
                          @for (status of statuses; track status) {
                            <option [value]="status" [selected]="status === item.status">
                              {{ status }}
                            </option>
                          }
                        </select>
                      </label>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (canLoadMore()) {
            <div class="mt-3 text-center">
              <button appButton variant="subtle" size="sm" type="button" (click)="loadMore()">
                Load more ({{ state.list().items.length }} of {{ state.list().totalCount }})
              </button>
            </div>
          }
        }
      }
    }
  `,
})
export class List {
  protected readonly state = inject(WorkspaceState);
  protected readonly statusTone = STATUS_TONE;
  protected readonly priorityTone = PRIORITY_TONE;
  protected readonly statuses = BOARD_STATUSES;

  protected retry(): void {
    void this.state.loadList();
  }

  protected canLoadMore(): boolean {
    return hasMore(this.state.list());
  }

  protected loadMore(): void {
    void this.state.loadList(this.state.list().page + 1);
  }

  protected toggleSort(by: SortBy): void {
    const current = this.state.sort();
    this.state.setSort(by, current.by === by && current.dir === 'asc' ? 'desc' : 'asc');
  }

  protected ariaSort(by: SortBy): string | null {
    const current = this.state.sort();
    if (current.by !== by) return null;
    return current.dir === 'asc' ? 'ascending' : 'descending';
  }

  protected sortMarker(by: SortBy): string {
    const current = this.state.sort();
    if (current.by !== by) return '';
    return current.dir === 'asc' ? '↑' : '↓';
  }

  protected onMenuChange(item: TaskDto, event: Event): void {
    const value = (event.target as HTMLSelectElement).value as TaskItemStatus;
    if (value !== item.status) void this.state.moveTask(item, value);
  }
}
