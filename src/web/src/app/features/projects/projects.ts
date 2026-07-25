import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ButtonDirective } from '../../design-system/button';
import { EmptyStateComponent } from '../../design-system/empty-state';
import { SkeletonComponent } from '../../design-system/skeleton';
import { ProjectsState } from './projects-state';

@Component({
  selector: 'app-projects',
  imports: [RouterLink, DatePipe, ButtonDirective, EmptyStateComponent, SkeletonComponent],
  template: `
    <div class="flex flex-col gap-5">
      <header>
        <h1 class="text-xl font-semibold tracking-tight text-ink">Projects</h1>
        <p class="mt-0.5 text-sm text-ink-muted">Everything you're part of, in one place.</p>
      </header>

      @switch (projects.state().status) {
        @case ('loading') {
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (placeholder of [1, 2, 3]; track placeholder) {
              <app-skeleton class="h-32" />
            }
          </div>
        }
        @case ('error') {
          <div
            class="flex flex-col items-center gap-3 rounded-card border border-danger/30 bg-danger-soft px-6 py-10 text-center"
          >
            <p class="text-sm font-medium text-danger">
              {{ projects.state().problem?.title }}
            </p>
            <button appButton variant="ghost" type="button" (click)="retry()">Try again</button>
          </div>
        }
        @default {
          @if (projects.state().items.length === 0) {
            <app-empty-state
              title="No projects yet"
              description="Projects you belong to will appear here as soon as you're added to one."
            />
          } @else {
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              @for (project of projects.state().items; track project.id) {
                <a
                  data-testid="project-card"
                  [routerLink]="['/projects', project.id]"
                  class="group flex flex-col gap-2 rounded-card border border-line bg-surface p-4 shadow-raise transition-shadow hover:shadow-pop"
                >
                  <h2 class="text-sm font-semibold text-ink group-hover:text-accent-strong">
                    {{ project.name }}
                  </h2>
                  <p class="line-clamp-2 min-h-10 text-sm text-ink-muted">
                    {{ project.description || 'No description' }}
                  </p>
                  <p class="mt-auto flex items-center justify-between text-xs text-ink-faint">
                    <span>Owner · {{ project.owner.displayName }}</span>
                    <span>Updated {{ project.updatedAtUtc | date: 'MMM d' }}</span>
                  </p>
                </a>
              }
            </div>
          }
        }
      }
    </div>
  `,
})
export class Projects {
  protected readonly projects = inject(ProjectsState);

  constructor() {
    void this.projects.load();
  }

  protected retry(): void {
    void this.projects.load();
  }
}
