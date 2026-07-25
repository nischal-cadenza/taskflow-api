import { Injectable, inject, signal } from '@angular/core';

import { Api } from '../../api/api';
import { apiV1ProjectsProjectIdGet } from '../../api/fn/projects/api-v-1-projects-project-id-get';
import { apiV1ProjectsProjectIdTasksGet } from '../../api/fn/tasks/api-v-1-projects-project-id-tasks-get';
import type { ProjectDto } from '../../api/models/project-dto';
import type { TaskDto } from '../../api/models/task-dto';
import type { TaskItemStatus } from '../../api/models/task-item-status';
import { toUiProblem } from '../../core/http/problem';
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
} from '../../core/state/async-state';

export const BOARD_STATUSES = ['To Do', 'In Progress', 'In Review', 'Done'] as const;
export const VIEW_STORAGE_KEY = 'taskflow.view';
export type WorkspaceView = 'board' | 'list';

type ColumnMap = Record<TaskItemStatus, PagedState<TaskDto>>;

const COLUMN_PAGE_SIZE = 100; // Platform cap: one query per column (research R11).
const LIST_PAGE_SIZE = 20;

const emptyColumns = (): ColumnMap => ({
  'To Do': pagedIdle(),
  'In Progress': pagedIdle(),
  'In Review': pagedIdle(),
  Done: pagedIdle(),
});

@Injectable({ providedIn: 'root' })
export class WorkspaceState {
  private readonly api = inject(Api);

  currentProjectId = '';

  private readonly projectSig = signal<AsyncState<ProjectDto>>(idle());
  readonly project = this.projectSig.asReadonly();

  private readonly columnsSig = signal<ColumnMap>(emptyColumns());
  readonly columns = this.columnsSig.asReadonly();

  private readonly listSig = signal<PagedState<TaskDto>>(pagedIdle());
  readonly list = this.listSig.asReadonly();

  private readonly viewSig = signal<WorkspaceView>(restoreView());
  readonly view = this.viewSig.asReadonly();

  setView(view: WorkspaceView): void {
    this.viewSig.set(view);
    sessionStorage.setItem(VIEW_STORAGE_KEY, view);
  }

  openProject(projectId: string): void {
    this.currentProjectId = projectId;
    this.projectSig.set(loading());
    this.columnsSig.set(emptyColumns());
    this.listSig.set(pagedIdle());

    void this.loadProject(projectId);
    for (const status of BOARD_STATUSES) {
      void this.loadColumn(status);
    }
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
      const result = await this.api.invoke(apiV1ProjectsProjectIdTasksGet, {
        projectId,
        Page: page,
        PageSize: LIST_PAGE_SIZE,
      });
      if (projectId !== this.currentProjectId) return;
      this.listSig.update((current) => pagedLoaded(current, result));
    } catch (error) {
      if (projectId !== this.currentProjectId) return;
      this.listSig.update((current) => pagedError(current, toUiProblem(error)));
    }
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
