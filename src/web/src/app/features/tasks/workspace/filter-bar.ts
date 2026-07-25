import { Component, computed, inject, signal } from '@angular/core';

import { Api } from '../../../platform/api/generated/api';
import { apiV1ProjectsProjectIdLabelsGet } from '../../../platform/api/generated/fn/labels/api-v-1-projects-project-id-labels-get';
import { apiV1ProjectsProjectIdMembersGet } from '../../../platform/api/generated/fn/projects/api-v-1-projects-project-id-members-get';
import type { LabelDto } from '../../../platform/api/generated/models/label-dto';
import type { TaskPriority } from '../../../platform/api/generated/models/task-priority';
import type { UserSummaryDto } from '../../../platform/api/generated/models/user-summary-dto';
import { ButtonDirective } from '../../../design-system/button';
import { BOARD_STATUSES, WorkspaceState, type WorkspaceFilters } from './workspace-state';

const PRIORITIES: readonly TaskPriority[] = ['Low', 'Medium', 'High', 'Critical'];
const SEARCH_DEBOUNCE_MS = 300;

interface FilterChip {
  key: keyof WorkspaceFilters;
  text: string;
}

/**
 * One filter bar for both views (clarification): live debounced search plus
 * single-select dimensions, each visible as a removable chip (FR-013/014).
 */
@Component({
  selector: 'app-filter-bar',
  imports: [ButtonDirective],
  template: `
    <div class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <label class="relative grow sm:max-w-64">
          <span class="sr-only">Search tasks</span>
          <input
            type="search"
            data-testid="filter-search"
            placeholder="Search title or description…"
            class="h-9 w-full rounded-ctl border border-line-strong bg-surface pl-3 pr-3 text-sm text-ink placeholder:text-ink-faint"
            [value]="state.filters().search ?? ''"
            (input)="onSearch($event)"
          />
        </label>

        <label>
          <span class="sr-only">Status</span>
          <select
            data-testid="filter-status"
            class="h-9 cursor-pointer rounded-ctl border border-line bg-surface px-2 text-sm text-ink-muted"
            (change)="onSelect('status', $event)"
          >
            <option value="" [selected]="!state.filters().status">Any status</option>
            @for (status of statuses; track status) {
              <option [value]="status" [selected]="state.filters().status === status">
                {{ status }}
              </option>
            }
          </select>
        </label>

        <label>
          <span class="sr-only">Priority</span>
          <select
            data-testid="filter-priority"
            class="h-9 cursor-pointer rounded-ctl border border-line bg-surface px-2 text-sm text-ink-muted"
            (change)="onSelect('priority', $event)"
          >
            <option value="" [selected]="!state.filters().priority">Any priority</option>
            @for (priority of priorities; track priority) {
              <option [value]="priority" [selected]="state.filters().priority === priority">
                {{ priority }}
              </option>
            }
          </select>
        </label>

        <label>
          <span class="sr-only">Assignee</span>
          <select
            data-testid="filter-assignee"
            class="h-9 max-w-40 cursor-pointer rounded-ctl border border-line bg-surface px-2 text-sm text-ink-muted"
            (change)="onSelect('assigneeId', $event)"
          >
            <option value="" [selected]="!state.filters().assigneeId">Any assignee</option>
            @for (member of members(); track member.id) {
              <option [value]="member.id" [selected]="state.filters().assigneeId === member.id">
                {{ member.displayName }}
              </option>
            }
          </select>
        </label>

        <label>
          <span class="sr-only">Label</span>
          <select
            data-testid="filter-label"
            class="h-9 max-w-36 cursor-pointer rounded-ctl border border-line bg-surface px-2 text-sm text-ink-muted"
            (change)="onSelect('labelId', $event)"
          >
            <option value="" [selected]="!state.filters().labelId">Any label</option>
            @for (item of labels(); track item.id) {
              <option [value]="item.id" [selected]="state.filters().labelId === item.id">
                {{ item.name }}
              </option>
            }
          </select>
        </label>

        <label class="flex items-center gap-1 text-sm text-ink-muted">
          <span class="sr-only">Due from</span>
          <input
            type="date"
            data-testid="filter-due-from"
            aria-label="Due from"
            class="h-9 rounded-ctl border border-line bg-surface px-2 text-xs text-ink-muted"
            [value]="state.filters().dueFrom ?? ''"
            (change)="onDate('dueFrom', $event)"
          />
          –
          <span class="sr-only">Due to</span>
          <input
            type="date"
            data-testid="filter-due-to"
            aria-label="Due to"
            class="h-9 rounded-ctl border border-line bg-surface px-2 text-xs text-ink-muted"
            [value]="state.filters().dueTo ?? ''"
            (change)="onDate('dueTo', $event)"
          />
        </label>

        <label
          class="flex h-9 cursor-pointer items-center gap-1.5 rounded-ctl border border-line bg-surface px-2.5 text-sm text-ink-muted"
        >
          <input
            type="checkbox"
            data-testid="filter-overdue"
            class="cursor-pointer accent-(--color-danger)"
            [checked]="state.filters().overdue === true"
            (change)="onOverdue($event)"
          />
          Overdue only
        </label>
      </div>

      @if (chips().length > 0) {
        <div class="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          @for (chip of chips(); track chip.key) {
            <span
              data-testid="filter-chip"
              class="inline-flex items-center gap-1 rounded-pill bg-accent-soft py-0.5 pl-2.5 pr-1 text-xs font-medium text-accent-strong"
            >
              {{ chip.text }}
              <button
                type="button"
                class="grid size-4 cursor-pointer place-items-center rounded-pill hover:bg-accent/20"
                [attr.aria-label]="'Remove filter: ' + chip.text"
                (click)="remove(chip.key)"
              >
                ✕
              </button>
            </span>
          }
          <button
            data-testid="filter-clear-all"
            appButton
            variant="subtle"
            size="sm"
            type="button"
            (click)="state.clearFilters()"
          >
            Clear all
          </button>
        </div>
      }
    </div>
  `,
})
export class FilterBar {
  protected readonly state = inject(WorkspaceState);
  private readonly api = inject(Api);

  protected readonly statuses = BOARD_STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly members = signal<UserSummaryDto[]>([]);
  protected readonly labels = signal<LabelDto[]>([]);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly chips = computed<FilterChip[]>(() => {
    const filters = this.state.filters();
    const chips: FilterChip[] = [];
    if (filters.search) chips.push({ key: 'search', text: `"${filters.search}"` });
    if (filters.status) chips.push({ key: 'status', text: filters.status });
    if (filters.priority) chips.push({ key: 'priority', text: filters.priority });
    if (filters.assigneeId) {
      const member = this.members().find((candidate) => candidate.id === filters.assigneeId);
      chips.push({ key: 'assigneeId', text: member?.displayName ?? 'Assignee' });
    }
    if (filters.labelId) {
      const item = this.labels().find((candidate) => candidate.id === filters.labelId);
      chips.push({ key: 'labelId', text: item?.name ?? 'Label' });
    }
    if (filters.dueFrom) chips.push({ key: 'dueFrom', text: `From ${filters.dueFrom}` });
    if (filters.dueTo) chips.push({ key: 'dueTo', text: `To ${filters.dueTo}` });
    if (filters.overdue) chips.push({ key: 'overdue', text: 'Overdue only' });
    return chips;
  });

  constructor() {
    void this.loadPickers();
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(
      () => this.state.updateFilters({ search: value || undefined }),
      SEARCH_DEBOUNCE_MS,
    );
  }

  protected onSelect(key: 'status' | 'priority' | 'assigneeId' | 'labelId', event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.state.updateFilters({ [key]: value || undefined });
  }

  protected onDate(key: 'dueFrom' | 'dueTo', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.state.updateFilters({ [key]: value || undefined });
  }

  protected onOverdue(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.state.updateFilters({ overdue: checked || undefined });
  }

  protected remove(key: keyof WorkspaceFilters): void {
    this.state.updateFilters({ [key]: undefined });
  }

  private async loadPickers(): Promise<void> {
    const projectId = this.state.currentProjectId;
    try {
      const [membersPage, labelsPage] = await Promise.all([
        this.api.invoke(apiV1ProjectsProjectIdMembersGet, { projectId, page: 1, pageSize: 100 }),
        this.api.invoke(apiV1ProjectsProjectIdLabelsGet, { projectId, page: 1, pageSize: 100 }),
      ]);
      this.members.set((membersPage.items ?? []).map((member) => member.user));
      this.labels.set(labelsPage.items ?? []);
    } catch {
      // Pickers degrade silently to their default options; filtering by the
      // other dimensions keeps working (US5 covers surfaced failures).
    }
  }
}
