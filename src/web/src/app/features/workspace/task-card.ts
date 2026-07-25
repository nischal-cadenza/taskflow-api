import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { TaskDto } from '../../api/models/task-dto';
import { BadgeComponent } from '../../shared/ui/badge';
import { PRIORITY_TONE } from './tones';

const VISIBLE_LABELS = 3;

@Component({
  selector: 'app-task-card',
  imports: [DatePipe, RouterLink, BadgeComponent],
  template: `
    <a
      data-testid="task-card"
      [routerLink]="['/projects', task().projectId, 'tasks', task().id]"
      class="block rounded-card border border-line bg-surface p-3 shadow-raise transition-shadow hover:shadow-pop"
    >
      <h3 class="line-clamp-2 text-sm font-medium text-ink">{{ task().title }}</h3>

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
    </a>
  `,
})
export class TaskCard {
  readonly task = input.required<TaskDto>();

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
}
