import { Injectable, inject, signal } from '@angular/core';

import { Api } from '../../platform/api/generated/api';
import { apiV1TasksTaskIdActivityGet } from '../../platform/api/generated/fn/activity/api-v-1-tasks-task-id-activity-get';
import { apiV1CommentsCommentIdDelete } from '../../platform/api/generated/fn/comments/api-v-1-comments-comment-id-delete';
import { apiV1CommentsCommentIdPatch } from '../../platform/api/generated/fn/comments/api-v-1-comments-comment-id-patch';
import { apiV1TasksTaskIdCommentsGet } from '../../platform/api/generated/fn/comments/api-v-1-tasks-task-id-comments-get';
import { apiV1TasksTaskIdCommentsPost } from '../../platform/api/generated/fn/comments/api-v-1-tasks-task-id-comments-post';
import { apiV1TasksTaskIdGet } from '../../platform/api/generated/fn/tasks/api-v-1-tasks-task-id-get';
import type { ActivityDto } from '../../platform/api/generated/models/activity-dto';
import type { CommentDto } from '../../platform/api/generated/models/comment-dto';
import type { TaskDto } from '../../platform/api/generated/models/task-dto';
import type { TaskItemStatus } from '../../platform/api/generated/models/task-item-status';
import { toUiProblem } from '../../platform/http/problem';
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
  type UiProblem,
} from '../../platform/state/async-state';

const PAGE_SIZE = 20;

/** Detail panel state: the task plus its comment thread and audit history. */
@Injectable({ providedIn: 'root' })
export class TaskDetailState {
  private readonly api = inject(Api);

  taskId = '';

  private readonly taskSig = signal<AsyncState<TaskDto>>(idle());
  readonly task = this.taskSig.asReadonly();

  private readonly commentsSig = signal<PagedState<CommentDto>>(pagedIdle());
  readonly comments = this.commentsSig.asReadonly();

  private readonly activitySig = signal<PagedState<ActivityDto>>(pagedIdle());
  readonly activity = this.activitySig.asReadonly();

  /** Set when a comment write fails — the form keeps the input (US5). */
  readonly commentProblem = signal<UiProblem | null>(null);

  open(taskId: string): void {
    this.taskId = taskId;
    this.taskSig.set(loading());
    this.commentsSig.set(pagedIdle());
    this.activitySig.set(pagedIdle());
    this.commentProblem.set(null);

    void this.loadTask();
    void this.loadComments();
    void this.loadActivity();
  }

  /** Optimistic local status update (the workspace owns the transport). */
  applyStatus(status: TaskItemStatus): void {
    this.taskSig.update((current) =>
      current.status === 'loaded' ? loaded({ ...current.data, status }) : current,
    );
  }

  async loadTask(): Promise<void> {
    const taskId = this.taskId;
    try {
      const task = await this.api.invoke(apiV1TasksTaskIdGet, { taskId });
      if (taskId === this.taskId) this.taskSig.set(loaded(task));
    } catch (error) {
      if (taskId === this.taskId) this.taskSig.set(errored(toUiProblem(error)));
    }
  }

  async loadComments(page = 1): Promise<void> {
    const taskId = this.taskId;
    this.commentsSig.update((current) => pagedLoading(current));
    try {
      const result = await this.api.invoke(apiV1TasksTaskIdCommentsGet, {
        taskId,
        page,
        pageSize: PAGE_SIZE,
      });
      if (taskId === this.taskId)
        this.commentsSig.update((current) => pagedLoaded(current, result));
    } catch (error) {
      if (taskId === this.taskId)
        this.commentsSig.update((current) => pagedError(current, toUiProblem(error)));
    }
  }

  async loadActivity(page = 1): Promise<void> {
    const taskId = this.taskId;
    this.activitySig.update((current) => pagedLoading(current));
    try {
      const result = await this.api.invoke(apiV1TasksTaskIdActivityGet, {
        taskId,
        page,
        pageSize: PAGE_SIZE,
      });
      if (taskId === this.taskId)
        this.activitySig.update((current) => pagedLoaded(current, result));
    } catch (error) {
      if (taskId === this.taskId)
        this.activitySig.update((current) => pagedError(current, toUiProblem(error)));
    }
  }

  /** Appends to the end — the thread is oldest-first (FR-023). */
  async addComment(body: string): Promise<boolean> {
    this.commentProblem.set(null);
    try {
      const created = await this.api.invoke(apiV1TasksTaskIdCommentsPost, {
        taskId: this.taskId,
        body: { body },
      });
      this.commentsSig.update((current) => ({
        ...current,
        items: [...current.items, created],
        totalCount: current.totalCount + 1,
      }));
      return true;
    } catch (error) {
      this.commentProblem.set(toUiProblem(error));
      return false;
    }
  }

  async updateComment(commentId: string, body: string): Promise<boolean> {
    this.commentProblem.set(null);
    try {
      const updated = await this.api.invoke(apiV1CommentsCommentIdPatch, {
        commentId,
        body: { body },
      });
      this.commentsSig.update((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === commentId ? updated : item)),
      }));
      return true;
    } catch (error) {
      this.commentProblem.set(toUiProblem(error));
      return false;
    }
  }

  async deleteComment(commentId: string): Promise<boolean> {
    this.commentProblem.set(null);
    try {
      await this.api.invoke(apiV1CommentsCommentIdDelete, { commentId });
      this.commentsSig.update((current) => ({
        ...current,
        items: current.items.filter((item) => item.id !== commentId),
        totalCount: Math.max(0, current.totalCount - 1),
      }));
      return true;
    } catch (error) {
      this.commentProblem.set(toUiProblem(error));
      return false;
    }
  }
}
