import { Component, effect, inject, input, untracked } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { ButtonDirective } from '../../shared/ui/button';
import { SkeletonComponent } from '../../shared/ui/skeleton';
import { Board } from './board';
import { FilterBar } from './filter-bar';
import { List } from './list';
import { ViewToggle } from './view-toggle';
import { WorkspaceState } from './workspace-state';

/** Project workspace page: header, filter bar, view toggle, board/list, detail outlet. */
@Component({
  selector: 'app-workspace',
  imports: [
    RouterLink,
    RouterOutlet,
    Board,
    FilterBar,
    List,
    ViewToggle,
    ButtonDirective,
    SkeletonComponent,
  ],
  template: `
    <div class="flex flex-col gap-4">
      @switch (state.project().status) {
        @case ('error') {
          <div
            class="flex flex-col items-center gap-3 rounded-card border border-danger/30 bg-danger-soft px-6 py-10 text-center"
          >
            <p class="text-sm text-danger">Couldn't open this project.</p>
            <button appButton variant="ghost" type="button" (click)="reload()">Try again</button>
          </div>
        }
        @default {
          <header class="flex flex-wrap items-end justify-between gap-3">
            <div class="min-w-0">
              @if (state.project().status === 'loaded') {
                <h1 class="truncate text-xl font-semibold tracking-tight text-ink">
                  {{ projectName() }}
                </h1>
                <p class="mt-0.5 line-clamp-1 text-sm text-ink-muted">
                  {{ projectDescription() || 'No description' }}
                </p>
              } @else {
                <app-skeleton class="h-6 w-48" />
                <app-skeleton class="mt-2 h-4 w-72" />
              }
            </div>
            <div class="flex items-center gap-2">
              <app-view-toggle />
              <a appButton size="sm" routerLink="new-task" data-testid="new-task">New task</a>
            </div>
          </header>

          <app-filter-bar />

          @if (state.view() === 'board') {
            <app-board />
          } @else {
            <app-list />
          }
        }
      }
    </div>

    <router-outlet />
  `,
})
export class Workspace {
  readonly projectId = input.required<string>();
  protected readonly state = inject(WorkspaceState);

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => this.state.openProject(id));
    });
    effect(() => {
      if (this.state.view() === 'list' && this.state.list().status === 'idle') {
        untracked(() => void this.state.loadList());
      }
    });
  }

  protected projectName(): string {
    const project = this.state.project();
    return project.status === 'loaded' ? project.data.name : '';
  }

  protected projectDescription(): string | null {
    const project = this.state.project();
    return project.status === 'loaded' ? project.data.description : null;
  }

  protected reload(): void {
    this.state.openProject(this.projectId());
  }
}
