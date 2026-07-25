import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';

import type { ActivityDto } from '../../platform/api/generated/models/activity-dto';
import { hasMore } from '../../platform/state/async-state';
import { ButtonDirective } from '../../design-system/button';
import { SkeletonComponent } from '../../design-system/skeleton';
import { TaskDetailState } from './task-detail-state';

/**
 * The read-only audit trail (FR-024), user-facing label "Activity":
 * creation, per-field changes with old → new values, label add/remove.
 */
@Component({
  selector: 'app-activity',
  imports: [DatePipe, ButtonDirective, SkeletonComponent],
  template: `
    <section aria-labelledby="activity-heading" class="flex flex-col gap-3">
      <h3 id="activity-heading" class="text-sm font-semibold text-ink">Activity</h3>

      @switch (detail.activity().status) {
        @case ('loading') {
          <app-skeleton class="h-12" />
        }
        @case ('error') {
          <div class="rounded-card border border-danger/30 bg-danger-soft p-3 text-center">
            <p class="text-xs text-danger">{{ detail.activity().problem?.title }}</p>
            <button
              appButton
              variant="ghost"
              size="sm"
              type="button"
              class="mt-2"
              (click)="retry()"
            >
              Try again
            </button>
          </div>
        }
        @default {
          @if (detail.activity().items.length === 0) {
            <p
              class="rounded-card border border-dashed border-line-strong px-3 py-5 text-center text-xs text-ink-faint"
            >
              No history yet.
            </p>
          } @else {
            <ol class="flex flex-col gap-2 border-l border-line pl-3">
              @for (entry of detail.activity().items; track entry.id) {
                <li data-testid="activity-entry" class="text-xs leading-relaxed text-ink-muted">
                  <span class="font-medium text-ink">{{ entry.actor.displayName }}</span>
                  {{ describe(entry) }}
                  <span class="text-ink-faint">
                    · {{ entry.occurredAtUtc | date: 'MMM d, h:mm a' }}</span
                  >
                </li>
              }
            </ol>
            @if (canLoadMore()) {
              <button
                data-testid="activity-load-more"
                appButton
                variant="subtle"
                size="sm"
                type="button"
                (click)="loadMore()"
              >
                Load more ({{ detail.activity().items.length }} of
                {{ detail.activity().totalCount }})
              </button>
            }
          }
        }
      }
    </section>
  `,
})
export class Activity {
  protected readonly detail = inject(TaskDetailState);

  protected describe(entry: ActivityDto): string {
    switch (entry.type) {
      case 'Created':
        return 'created this task';
      case 'FieldChanged':
        return `changed ${entry.field ?? 'a field'}: "${entry.oldValue ?? '—'}" → "${entry.newValue ?? '—'}"`;
      case 'LabelAdded':
        return `added label "${entry.newValue ?? ''}"`;
      case 'LabelRemoved':
        return `removed label "${entry.oldValue ?? ''}"`;
      default:
        return 'updated this task';
    }
  }

  protected retry(): void {
    void this.detail.loadActivity();
  }

  protected canLoadMore(): boolean {
    return hasMore(this.detail.activity());
  }

  protected loadMore(): void {
    void this.detail.loadActivity(this.detail.activity().page + 1);
  }
}
