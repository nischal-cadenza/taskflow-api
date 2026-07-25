import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { BadgeComponent } from '../../shared/ui/badge';
import { ButtonDirective } from '../../shared/ui/button';
import { EmptyStateComponent } from '../../shared/ui/empty-state';
import { SkeletonComponent } from '../../shared/ui/skeleton';
import { PRIORITY_TONE, STATUS_TONE } from './tones';
import { WorkspaceState } from './workspace-state';

/** The organized-list alternative (FR-010); newest first by platform default. */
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
          <app-empty-state
            title="No tasks here yet"
            description="Tasks created in this project will show up in this list."
          />
        } @else {
          <div class="overflow-x-auto rounded-card border border-line bg-surface">
            <table class="w-full min-w-160 border-collapse text-sm">
              <thead>
                <tr class="border-b border-line text-left text-xs text-ink-muted">
                  <th scope="col" class="px-3 py-2 font-medium">Task</th>
                  <th scope="col" class="px-3 py-2 font-medium">Status</th>
                  <th scope="col" class="px-3 py-2 font-medium">Priority</th>
                  <th scope="col" class="px-3 py-2 font-medium">Due</th>
                  <th scope="col" class="px-3 py-2 font-medium">Assignee</th>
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
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    }
  `,
})
export class List {
  protected readonly state = inject(WorkspaceState);
  protected readonly statusTone = STATUS_TONE;
  protected readonly priorityTone = PRIORITY_TONE;

  protected retry(): void {
    void this.state.loadList();
  }
}
