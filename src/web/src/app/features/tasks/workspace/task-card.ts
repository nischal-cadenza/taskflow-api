import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { TaskDto } from '../../../platform/api/generated/models/task-dto';
import type { TaskItemStatus } from '../../../platform/api/generated/models/task-item-status';
import { BadgeComponent } from '../../../design-system/badge';
import { PRIORITY_TONE } from './tones';
import { BOARD_STATUSES } from './workspace-state';

const VISIBLE_LABELS = 3;

@Component({
  selector: 'app-task-card',
  imports: [DatePipe, RouterLink, BadgeComponent],
  template: `
    <article
      data-testid="task-card"
      class="rounded-card border border-line bg-surface p-3 shadow-raise transition-shadow hover:shadow-pop"
    >
      <div class="flex items-start justify-between gap-2">
        <h3 class="line-clamp-2 text-sm font-medium">
          <!-- stopPropagation: keep CDK drag from swallowing clicks on links/controls -->
          <a
            [routerLink]="['/projects', task().projectId, 'tasks', task().id]"
            class="text-ink hover:text-accent-strong"
            (mousedown)="$event.stopPropagation()"
            (touchstart)="$event.stopPropagation()"
          >
            {{ task().title }}
          </a>
        </h3>
        <label
          class="shrink-0"
          (mousedown)="$event.stopPropagation()"
          (touchstart)="$event.stopPropagation()"
        >
          <span class="sr-only">Move "{{ task().title }}" to status</span>
          <select
            data-testid="status-menu"
            [attr.aria-label]="'Move &quot;' + task().title + '&quot; to status'"
            class="h-6 max-w-24 cursor-pointer rounded-ctl border border-line bg-surface text-[11px] text-ink-muted"
            (change)="onMenuChange($event)"
          >
            @for (status of statuses; track status) {
              <option [value]="status" [selected]="status === task().status">{{ status }}</option>
            }
          </select>
        </label>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-1.5">
        <app-badge [tone]="priorityTone()">{{ task().priority }}</app-badge>
        @if (task().dueDate; as due) {
          <span class="text-xs text-ink-faint">{{ due | date: 'MMM d' }}</span>
        }
        @if (task().isOverdue) {
          <app-badge tone="danger">Overdue</app-badge>
        }
      </div>

      @if (task().labels.length > 0) {
        <div class="mt-2 flex flex-wrap items-center gap-1">
          @for (taskLabel of visibleLabels(); track taskLabel.id) {
            <span
              class="inline-flex items-center gap-1 rounded-pill bg-sunken px-1.5 py-0.5 text-[11px] text-ink-muted"
            >
              <span
                class="size-1.5 rounded-pill"
                [style.background]="taskLabel.color || 'var(--color-ink-faint)'"
                aria-hidden="true"
              ></span>
              {{ taskLabel.name }}
            </span>
          }
          @if (extraLabels() > 0) {
            <span class="text-[11px] text-ink-faint">+{{ extraLabels() }}</span>
          }
        </div>
      }

      <p class="mt-2 flex items-center gap-1.5 text-xs text-ink-faint">
        @if (task().assignee; as assignee) {
          <span
            class="grid size-5 place-items-center rounded-pill bg-accent-soft text-[10px] font-semibold text-accent-strong"
            aria-hidden="true"
          >
            {{ initials() }}
          </span>
          {{ assignee.displayName }}
        } @else {
          Unassigned
        }
      </p>
    </article>
  `,
})
export class TaskCard {
  readonly task = input.required<TaskDto>();
  readonly moved = output<TaskItemStatus>();

  protected readonly statuses = BOARD_STATUSES;
  protected readonly priorityTone = computed(() => PRIORITY_TONE[this.task().priority]);
  protected readonly visibleLabels = computed(() => this.task().labels.slice(0, VISIBLE_LABELS));
  protected readonly extraLabels = computed(() =>
    Math.max(0, this.task().labels.length - VISIBLE_LABELS),
  );
  protected readonly initials = computed(() =>
    (this.task().assignee?.displayName ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(''),
  );

  protected onMenuChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as TaskItemStatus;
    if (value !== this.task().status) this.moved.emit(value);
  }
}
