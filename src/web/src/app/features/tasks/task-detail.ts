import { A11yModule } from '@angular/cdk/a11y';
import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import type { TaskItemStatus } from '../../platform/api/generated/models/task-item-status';
import { BadgeComponent } from '../../design-system/badge';
import { ButtonDirective } from '../../design-system/button';
import { AppDialog } from '../../design-system/dialog';
import { SkeletonComponent } from '../../design-system/skeleton';
import { PRIORITY_TONE } from './workspace/tones';
import { BOARD_STATUSES, WorkspaceState } from './workspace/workspace-state';
import { Activity } from './activity';
import { Comments } from './comments';
import { TaskDetailState } from './task-detail-state';

/**
 * Deep-linkable task detail overlay (FR-022): renders over the workspace at
 * /projects/:projectId/tasks/:taskId, focus-trapped, Escape/backdrop closes
 * back to the workspace.
 */
@Component({
  selector: 'app-task-detail',
  host: { '(document:keydown.escape)': 'close()' },
  imports: [
    A11yModule,
    DatePipe,
    RouterLink,
    Activity,
    BadgeComponent,
    ButtonDirective,
    Comments,
    SkeletonComponent,
  ],
  template: `
    <div class="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        class="absolute inset-0 cursor-default bg-ink/40"
        aria-label="Close task details"
        (click)="close()"
      ></button>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-title"
        cdkTrapFocus
        cdkTrapFocusAutoCapture
        class="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-surface shadow-pop"
      >
        <header
          class="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-surface px-5 py-4"
        >
          <div class="min-w-0">
            @switch (detail.task().status) {
              @case ('loaded') {
                <h2 id="task-detail-title" class="text-lg font-semibold leading-snug text-ink">
                  {{ title() }}
                </h2>
              }
              @case ('error') {
                <h2 id="task-detail-title" class="text-lg font-semibold text-ink">Task details</h2>
              }
              @default {
                <app-skeleton class="h-6 w-56" />
              }
            }
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            @if (loadedTask()) {
              <a appButton variant="ghost" size="sm" routerLink="edit" data-testid="detail-edit">
                Edit
              </a>
              <button
                appButton
                variant="subtle"
                size="sm"
                type="button"
                data-testid="detail-delete"
                (click)="remove()"
              >
                Delete
              </button>
            }
            <button
              appButton
              variant="subtle"
              size="sm"
              type="button"
              aria-label="Close"
              (click)="close()"
            >
              ✕
            </button>
          </div>
        </header>

        <div class="flex flex-col gap-6 px-5 py-4">
          @switch (detail.task().status) {
            @case ('loading') {
              <app-skeleton class="h-40" />
            }
            @case ('error') {
              <div class="flex flex-col items-center gap-3 px-4 py-12 text-center">
                <h3 class="text-base font-semibold text-ink">This task isn't available</h3>
                <p class="text-sm text-ink-muted">
                  It may have been removed, or the address may be wrong.
                </p>
                <button appButton variant="ghost" type="button" (click)="close()">
                  Back to the board
                </button>
              </div>
            }
            @case ('loaded') {
              @if (loadedTask(); as item) {
                <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt class="text-xs text-ink-faint">Status</dt>
                    <dd class="mt-1">
                      <label>
                        <span class="sr-only">Move to status</span>
                        <select
                          data-testid="detail-status"
                          class="h-8 w-full cursor-pointer rounded-ctl border border-line bg-surface px-1 text-sm text-ink"
                          (change)="onStatusChange($event)"
                        >
                          @for (status of statuses; track status) {
                            <option [value]="status" [selected]="status === item.status">
                              {{ status }}
                            </option>
                          }
                        </select>
                      </label>
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-ink-faint">Priority</dt>
                    <dd class="mt-1">
                      <app-badge [tone]="priorityTone()">{{ item.priority }}</app-badge>
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-ink-faint">Due date</dt>
                    <dd class="mt-1 flex items-center gap-1.5 text-ink">
                      @if (item.dueDate; as due) {
                        {{ due | date: 'MMM d, y' }}
                        @if (item.isOverdue) {
                          <app-badge tone="danger">Overdue</app-badge>
                        }
                      } @else {
                        <span class="text-ink-faint">No due date</span>
                      }
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-ink-faint">Assignee</dt>
                    <dd class="mt-1 text-ink">
                      @if (item.assignee; as assignee) {
                        {{ assignee.displayName }}
                      } @else {
                        <span class="text-ink-faint">Unassigned</span>
                      }
                    </dd>
                  </div>
                  <div class="col-span-2">
                    <dt class="text-xs text-ink-faint">Labels</dt>
                    <dd class="mt-1 flex flex-wrap gap-1">
                      @for (taskLabel of item.labels; track taskLabel.id) {
                        <span
                          class="inline-flex items-center gap-1 rounded-pill bg-sunken px-2 py-0.5 text-xs text-ink-muted"
                        >
                          <span
                            class="size-1.5 rounded-pill"
                            [style.background]="taskLabel.color || 'var(--color-ink-faint)'"
                            aria-hidden="true"
                          ></span>
                          {{ taskLabel.name }}
                        </span>
                      } @empty {
                        <span class="text-xs text-ink-faint">No labels</span>
                      }
                    </dd>
                  </div>
                </dl>

                <div>
                  <h3 class="text-xs text-ink-faint">Description</h3>
                  @if (item.description; as description) {
                    <p class="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                      {{ description }}
                    </p>
                  } @else {
                    <p class="mt-1 text-sm text-ink-faint">No description</p>
                  }
                </div>

                <p class="text-xs text-ink-faint">
                  Created {{ item.createdAtUtc | date: 'MMM d, y' }} · Updated
                  {{ item.updatedAtUtc | date: 'MMM d, y' }}
                </p>

                <hr class="border-line" />
                <app-comments [ownerId]="ownerId()" />
                <hr class="border-line" />
                <app-activity />
              }
            }
          }
        </div>
      </div>
    </div>
  `,
})
export class TaskDetail {
  readonly taskId = input.required<string>();
  readonly projectId = input.required<string>();

  protected readonly detail = inject(TaskDetailState);
  private readonly workspace = inject(WorkspaceState);
  private readonly router = inject(Router);
  private readonly dialog = inject(AppDialog);

  protected readonly statuses = BOARD_STATUSES;

  protected readonly ownerId = computed(() => {
    const project = this.workspace.project();
    return project.status === 'loaded' ? project.data.owner.id : undefined;
  });

  protected readonly loadedTask = computed(() => {
    const task = this.detail.task();
    return task.status === 'loaded' ? task.data : null;
  });

  protected readonly title = computed(() => this.loadedTask()?.title ?? '');
  protected readonly priorityTone = computed(() => {
    const task = this.loadedTask();
    return task ? PRIORITY_TONE[task.priority] : 'neutral';
  });

  constructor() {
    effect(() => {
      const id = this.taskId();
      untracked(() => this.detail.open(id));
    });
  }

  protected close(): void {
    void this.router.navigate(['/projects', this.projectId()]);
  }

  /** FR-021: deletion is confirmed by name and warns that it is permanent. */
  protected async remove(): Promise<void> {
    const task = this.loadedTask();
    if (!task) return;

    const confirmed = await this.dialog.confirm({
      title: `Delete "${task.title}"?`,
      message: 'This task, its comments, and its history will be permanently deleted.',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!confirmed) return;

    if (await this.workspace.deleteTask(task)) this.close();
  }

  protected async onStatusChange(event: Event): Promise<void> {
    const task = this.loadedTask();
    if (!task) return;
    const to = (event.target as HTMLSelectElement).value as TaskItemStatus;
    if (to === task.status) return;

    const from = task.status;
    this.detail.applyStatus(to);
    const saved = await this.workspace.moveTask(task, to);
    if (!saved) this.detail.applyStatus(from);
  }
}
