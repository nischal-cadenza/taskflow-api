import { Injectable, computed, inject, signal } from '@angular/core';

import { Api } from '../../../platform/api/generated/api';
import { apiV1ProjectsProjectIdGet } from '../../../platform/api/generated/fn/projects/api-v-1-projects-project-id-get';
import { apiV1ProjectsProjectIdTasksGet } from '../../../platform/api/generated/fn/tasks/api-v-1-projects-project-id-tasks-get';
import { apiV1TasksTaskIdDelete } from '../../../platform/api/generated/fn/tasks/api-v-1-tasks-task-id-delete';
import { apiV1TasksTaskIdPatch } from '../../../platform/api/generated/fn/tasks/api-v-1-tasks-task-id-patch';
import type { ProjectDto } from '../../../platform/api/generated/models/project-dto';
import type { TaskDto } from '../../../platform/api/generated/models/task-dto';
import type { TaskItemStatus } from '../../../platform/api/generated/models/task-item-status';
import type { TaskPriority } from '../../../platform/api/generated/models/task-priority';
import { toUiProblem } from '../../../platform/http/problem';
import {
  errored,
  idle,
  loaded,
  loading,
  pagedError,
  pagedIdle,
  pagedLoaded,
  pagedLoading,
  type AsyncState,
  type PagedState,
} from '../../../platform/state/async-state';
import { ToastService } from '../../../design-system/toast';

export const BOARD_STATUSES = ['To Do', 'In Progress', 'In Review', 'Done'] as const;
export const PRIORITIES = [
  'Low',
  'Medium',
  'High',
  'Critical',
] as const satisfies readonly TaskPriority[];
export const VIEW_STORAGE_KEY = 'taskflow.view';
export type WorkspaceView = 'board' | 'list';

/** One value per dimension — mirrors the platform's filtering exactly. */
export interface WorkspaceFilters {
  search?: string;
  status?: TaskItemStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  labelId?: string;
  dueFrom?: string;
  dueTo?: string;
  overdue?: boolean;
}

export type SortBy = 'createdAt' | 'dueDate' | 'priority' | 'title';
export interface TaskSort {
  by: SortBy;
  dir: 'asc' | 'desc';
}

type ColumnMap = Record<TaskItemStatus, PagedState<TaskDto>>;

const COLUMN_PAGE_SIZE = 100; // Platform cap: one query per column (research R11).
const LIST_PAGE_SIZE = 20;
const DEFAULT_SORT: TaskSort = { by: 'createdAt', dir: 'desc' }; // Platform default.

const emptyColumns = (): ColumnMap => ({
  'To Do': pagedIdle(),
  'In Progress': pagedIdle(),
  'In Review': pagedIdle(),
  Done: pagedIdle(),
});

@Injectable({ providedIn: 'root' })
export class WorkspaceState {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);

  currentProjectId = '';

  private readonly projectSig = signal<AsyncState<ProjectDto>>(idle());
  readonly project = this.projectSig.asReadonly();

  private readonly columnsSig = signal<ColumnMap>(emptyColumns());
  readonly columns = this.columnsSig.asReadonly();

  private readonly listSig = signal<PagedState<TaskDto>>(pagedIdle());
  readonly list = this.listSig.asReadonly();

  private readonly viewSig = signal<WorkspaceView>(restoreView());
  readonly view = this.viewSig.asReadonly();

  private readonly filtersSig = signal<WorkspaceFilters>({});
  readonly filters = this.filtersSig.asReadonly();

  private readonly sortSig = signal<TaskSort>(DEFAULT_SORT);
  readonly sort = this.sortSig.asReadonly();

  readonly activeFilterCount = computed(
    () => Object.values(this.filtersSig()).filter((value) => value !== undefined).length,
  );

  /** Board collapse (clarification): an active status filter → one column. */
  readonly visibleStatuses = computed<readonly TaskItemStatus[]>(() => {
    const status = this.filtersSig().status;
    return status ? [status] : [...BOARD_STATUSES];
  });

  setView(view: WorkspaceView): void {
    this.viewSig.set(view);
    sessionStorage.setItem(VIEW_STORAGE_KEY, view);
  }

  openProject(projectId: string): void {
    this.currentProjectId = projectId;
    this.projectSig.set(loading());
    this.filtersSig.set({});
    this.sortSig.set(DEFAULT_SORT);
    this.columnsSig.set(emptyColumns());
    this.listSig.set(pagedIdle());

    void this.loadProject(projectId);
    this.reloadColumns();
  }

  /** Merge a filter patch (undefined removes the dimension) and refetch. */
  updateFilters(patch: Partial<WorkspaceFilters>): void {
    const merged: WorkspaceFilters = { ...this.filtersSig(), ...patch };
    for (const key of Object.keys(merged) as (keyof WorkspaceFilters)[]) {
      if (merged[key] === undefined) delete merged[key];
    }
    this.filtersSig.set(merged);
    this.refetchForQueryChange();
  }

  clearFilters(): void {
    this.filtersSig.set({});
    this.refetchForQueryChange();
  }

  /** Sorting affects the list only (the board's order is the platform default). */
  setSort(by: SortBy, dir: TaskSort['dir']): void {
    this.sortSig.set({ by, dir });
    if (this.listSig().status !== 'idle') void this.loadList();
  }

  async loadColumn(status: TaskItemStatus, page = 1): Promise<void> {
    const projectId = this.currentProjectId;
    this.columnsSig.update((map) => ({ ...map, [status]: pagedLoading(map[status]) }));
    try {
      const result = await this.api.invoke(apiV1ProjectsProjectIdTasksGet, {
        projectId,
        Status: status,
        Page: page,
        PageSize: COLUMN_PAGE_SIZE,
        ...this.sharedFilterParams(),
      });
      if (projectId !== this.currentProjectId) return;
      this.columnsSig.update((map) => ({ ...map, [status]: pagedLoaded(map[status], result) }));
    } catch (error) {
      if (projectId !== this.currentProjectId) return;
      this.columnsSig.update((map) => ({
        ...map,
        [status]: pagedError(map[status], toUiProblem(error)),
      }));
    }
  }

  async loadList(page = 1): Promise<void> {
    const projectId = this.currentProjectId;
    this.listSig.update((current) => pagedLoading(current));
    try {
      const sort = this.sortSig();
      const isDefaultSort = sort.by === DEFAULT_SORT.by && sort.dir === DEFAULT_SORT.dir;
      const result = await this.api.invoke(apiV1ProjectsProjectIdTasksGet, {
        projectId,
        Page: page,
        PageSize: LIST_PAGE_SIZE,
        Status: this.filtersSig().status,
        ...this.sharedFilterParams(),
        ...(isDefaultSort ? {} : { SortBy: sort.by, SortDir: sort.dir }),
      });
      if (projectId !== this.currentProjectId) return;
      this.listSig.update((current) => pagedLoaded(current, result));
    } catch (error) {
      if (projectId !== this.currentProjectId) return;
      this.listSig.update((current) => pagedError(current, toUiProblem(error)));
    }
  }

  /**
   * Optimistic status move (FR-015/016): the card moves immediately, one
   * dirty field is saved (per-field merge), and a failure visibly restores
   * the previous position with a retry.
   */
  async moveTask(task: TaskDto, to: TaskItemStatus): Promise<boolean> {
    const from = task.status;
    if (from === to) return true;

    this.applyMove(task, from, to);
    try {
      const updated = await this.api.invoke(apiV1TasksTaskIdPatch, {
        taskId: task.id,
        body: { status: to },
      });
      this.replaceTask(updated);
      return true;
    } catch {
      this.applyMove({ ...task, status: to }, to, from);
      this.toasts.show(`"${task.title}" wasn't saved. The move was undone.`, {
        tone: 'danger',
        action: { label: 'Retry', run: () => void this.moveTask(task, to) },
      });
      return false;
    }
  }

  private applyMove(task: TaskDto, from: TaskItemStatus, to: TaskItemStatus): void {
    const movedTask: TaskDto = { ...task, status: to };
    this.columnsSig.update((map) => {
      const source = map[from];
      const target = map[to];
      const wasInSource = source.items.some((item) => item.id === task.id);
      return {
        ...map,
        [from]: {
          ...source,
          items: source.items.filter((item) => item.id !== task.id),
          totalCount: Math.max(0, source.totalCount - (wasInSource ? 1 : 0)),
        },
        [to]: {
          ...target,
          items: [movedTask, ...target.items.filter((item) => item.id !== task.id)],
          totalCount: target.totalCount + 1,
        },
      };
    });
    this.listSig.update((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === task.id ? movedTask : item)),
    }));
  }

  /** A newly created task appears in its column and the list immediately. */
  addTask(created: TaskDto): void {
    this.columnsSig.update((map) => ({
      ...map,
      [created.status]: {
        ...map[created.status],
        items: [created, ...map[created.status].items],
        totalCount: map[created.status].totalCount + 1,
      },
    }));
    this.listSig.update((current) =>
      current.status === 'idle'
        ? current
        : { ...current, items: [created, ...current.items], totalCount: current.totalCount + 1 },
    );
  }

  /** Permanent deletion (FR-021): removes from every view after the platform confirms. */
  async deleteTask(target: TaskDto): Promise<boolean> {
    try {
      await this.api.invoke(apiV1TasksTaskIdDelete, { taskId: target.id });
      this.columnsSig.update((map) => {
        const next = { ...map };
        for (const status of BOARD_STATUSES) {
          const wasHere = next[status].items.some((item) => item.id === target.id);
          next[status] = {
            ...next[status],
            items: next[status].items.filter((item) => item.id !== target.id),
            totalCount: Math.max(0, next[status].totalCount - (wasHere ? 1 : 0)),
          };
        }
        return next;
      });
      this.listSig.update((current) => {
        const wasHere = current.items.some((item) => item.id === target.id);
        return {
          ...current,
          items: current.items.filter((item) => item.id !== target.id),
          totalCount: Math.max(0, current.totalCount - (wasHere ? 1 : 0)),
        };
      });
      this.toasts.show(`"${target.title}" was deleted.`, { tone: 'ok' });
      return true;
    } catch (error) {
      this.toasts.show(toUiProblem(error).title, { tone: 'danger' });
      return false;
    }
  }

  /** Swap in the platform's authoritative task after a successful write. */
  replaceTask(updated: TaskDto): void {
    this.columnsSig.update((map) => {
      const next = { ...map };
      for (const status of BOARD_STATUSES) {
        next[status] = {
          ...next[status],
          items: next[status].items.map((item) => (item.id === updated.id ? updated : item)),
        };
      }
      return next;
    });
    this.listSig.update((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }

  private refetchForQueryChange(): void {
    this.columnsSig.set(emptyColumns());
    this.reloadColumns();
    if (this.listSig().status !== 'idle') void this.loadList();
  }

  private reloadColumns(): void {
    for (const status of this.visibleStatuses()) {
      void this.loadColumn(status);
    }
  }

  private sharedFilterParams(): Record<string, string | boolean | undefined> {
    const filters = this.filtersSig();
    return {
      Search: filters.search,
      Priority: filters.priority,
      AssigneeId: filters.assigneeId,
      LabelId: filters.labelId,
      DueFrom: filters.dueFrom,
      DueTo: filters.dueTo,
      Overdue: filters.overdue,
    };
  }

  private async loadProject(projectId: string): Promise<void> {
    try {
      const project = await this.api.invoke(apiV1ProjectsProjectIdGet, { projectId });
      if (projectId !== this.currentProjectId) return;
      this.projectSig.set(loaded(project));
    } catch (error) {
      if (projectId !== this.currentProjectId) return;
      this.projectSig.set(errored(toUiProblem(error)));
    }
  }
}

function restoreView(): WorkspaceView {
  return sessionStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'board';
}
