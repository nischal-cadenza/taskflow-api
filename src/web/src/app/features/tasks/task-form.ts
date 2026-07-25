import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { Api } from '../../platform/api/generated/api';
import { apiV1ProjectsProjectIdLabelsGet } from '../../platform/api/generated/fn/labels/api-v-1-projects-project-id-labels-get';
import { apiV1ProjectsProjectIdMembersGet } from '../../platform/api/generated/fn/projects/api-v-1-projects-project-id-members-get';
import { apiV1TasksTaskIdLabelsLabelIdDelete } from '../../platform/api/generated/fn/labels/api-v-1-tasks-task-id-labels-label-id-delete';
import { apiV1TasksTaskIdLabelsLabelIdPut } from '../../platform/api/generated/fn/labels/api-v-1-tasks-task-id-labels-label-id-put';
import { apiV1ProjectsProjectIdTasksPost } from '../../platform/api/generated/fn/tasks/api-v-1-projects-project-id-tasks-post';
import { apiV1TasksTaskIdGet } from '../../platform/api/generated/fn/tasks/api-v-1-tasks-task-id-get';
import { apiV1TasksTaskIdPatch } from '../../platform/api/generated/fn/tasks/api-v-1-tasks-task-id-patch';
import type { CreateTaskRequest } from '../../platform/api/generated/models/create-task-request';
import type { LabelDto } from '../../platform/api/generated/models/label-dto';
import type { PatchTaskRequest } from '../../platform/api/generated/models/patch-task-request';
import type { TaskDto } from '../../platform/api/generated/models/task-dto';
import type { UserSummaryDto } from '../../platform/api/generated/models/user-summary-dto';
import { toUiProblem } from '../../platform/http/problem';
import { ButtonDirective } from '../../design-system/button';
import { AppDialog } from '../../design-system/dialog';
import { SkeletonComponent } from '../../design-system/skeleton';
import { BOARD_STATUSES, WorkspaceState } from './workspace/workspace-state';
import type { ConfirmsDiscard } from './form-guard';

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;

/**
 * Create/edit form (FR-017/018/019/020): platform defaults visible, pickers
 * project-scoped, dirty-fields-only saves with explicit nulls to clear, label
 * changes as attach/detach diffs, and platform 400s mapped per field.
 */
@Component({
  selector: 'app-task-form',
  host: { '(document:keydown.escape)': 'cancel()' },
  imports: [A11yModule, ReactiveFormsModule, ButtonDirective, SkeletonComponent],
  template: `
    <div class="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        class="absolute inset-0 cursor-default bg-ink/40"
        aria-label="Close form"
        (click)="cancel()"
      ></button>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-title"
        cdkTrapFocus
        cdkTrapFocusAutoCapture
        class="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-surface shadow-pop"
      >
        <header
          class="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-4"
        >
          <h2 id="task-form-title" class="text-lg font-semibold text-ink">
            {{ isEdit() ? 'Edit task' : 'New task' }}
          </h2>
          <button
            appButton
            variant="subtle"
            size="sm"
            type="button"
            aria-label="Close"
            (click)="cancel()"
          >
            ✕
          </button>
        </header>

        @if (isEdit() && !original()) {
          <div class="px-5 py-4"><app-skeleton class="h-40" /></div>
        } @else {
          <form
            [formGroup]="form"
            (ngSubmit)="submit()"
            novalidate
            class="flex flex-col gap-4 px-5 py-4"
          >
            <div class="flex flex-col gap-1">
              <label for="form-title" class="text-sm font-medium text-ink">Title</label>
              <input
                id="form-title"
                data-testid="form-title"
                type="text"
                formControlName="title"
                maxlength="200"
                class="h-10 rounded-ctl border border-line-strong bg-surface px-3 text-sm text-ink"
                [attr.aria-invalid]="!!fieldError('title')"
              />
              @if (fieldError('title'); as message) {
                <p class="text-xs text-danger" role="alert">{{ message }}</p>
              }
            </div>

            <div class="flex flex-col gap-1">
              <label for="form-description" class="text-sm font-medium text-ink">Description</label>
              <textarea
                id="form-description"
                data-testid="form-description"
                formControlName="description"
                rows="4"
                maxlength="4000"
                class="rounded-ctl border border-line-strong bg-surface p-3 text-sm text-ink"
              ></textarea>
              @if (fieldError('description'); as message) {
                <p class="text-xs text-danger" role="alert">{{ message }}</p>
              }
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="form-status" class="text-sm font-medium text-ink">Status</label>
                <select
                  id="form-status"
                  data-testid="form-status"
                  formControlName="status"
                  class="h-10 rounded-ctl border border-line-strong bg-surface px-2 text-sm text-ink disabled:opacity-60"
                >
                  @for (status of statuses; track status) {
                    <option [value]="status">{{ status }}</option>
                  }
                </select>
                @if (!isEdit()) {
                  <p class="text-xs text-ink-faint">New tasks start in To Do.</p>
                }
              </div>
              <div class="flex flex-col gap-1">
                <label for="form-priority" class="text-sm font-medium text-ink">Priority</label>
                <select
                  id="form-priority"
                  data-testid="form-priority"
                  formControlName="priority"
                  class="h-10 rounded-ctl border border-line-strong bg-surface px-2 text-sm text-ink"
                >
                  @for (priority of priorities; track priority) {
                    <option [value]="priority">{{ priority }}</option>
                  }
                </select>
              </div>
              <div class="flex flex-col gap-1">
                <label for="form-due" class="text-sm font-medium text-ink">Due date</label>
                <input
                  id="form-due"
                  data-testid="form-due"
                  type="date"
                  formControlName="dueDate"
                  class="h-10 rounded-ctl border border-line-strong bg-surface px-2 text-sm text-ink"
                />
                @if (fieldError('dueDate'); as message) {
                  <p class="text-xs text-danger" role="alert">{{ message }}</p>
                }
              </div>
              <div class="flex flex-col gap-1">
                <label for="form-assignee" class="text-sm font-medium text-ink">Assignee</label>
                <select
                  id="form-assignee"
                  data-testid="form-assignee"
                  formControlName="assigneeId"
                  class="h-10 rounded-ctl border border-line-strong bg-surface px-2 text-sm text-ink"
                >
                  <option value="">Unassigned</option>
                  @for (member of members(); track member.id) {
                    <option [value]="member.id">{{ member.displayName }}</option>
                  }
                </select>
                @if (fieldError('assigneeId'); as message) {
                  <p class="text-xs text-danger" role="alert">{{ message }}</p>
                }
              </div>
            </div>

            <fieldset class="flex flex-col gap-2">
              <legend class="text-sm font-medium text-ink">Labels</legend>
              <div class="flex flex-wrap gap-2">
                @for (item of labels(); track item.id) {
                  <label
                    class="flex cursor-pointer items-center gap-1.5 rounded-pill border border-line bg-surface px-2.5 py-1 text-xs text-ink-muted has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent-strong"
                  >
                    <input
                      type="checkbox"
                      [attr.data-testid]="'form-label-' + item.id"
                      class="cursor-pointer accent-(--color-accent)"
                      [checked]="selectedLabels().has(item.id)"
                      (change)="toggleLabel(item.id)"
                    />
                    <span
                      class="size-1.5 rounded-pill"
                      [style.background]="item.color || 'var(--color-ink-faint)'"
                      aria-hidden="true"
                    ></span>
                    {{ item.name }}
                  </label>
                } @empty {
                  <p class="text-xs text-ink-faint">This project has no labels yet.</p>
                }
              </div>
            </fieldset>

            @if (formError(); as message) {
              <p
                role="alert"
                class="rounded-ctl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
              >
                {{ message }} Your input is still here.
              </p>
            }

            <div class="mt-2 flex justify-end gap-2">
              <button appButton variant="ghost" type="button" (click)="cancel()">Cancel</button>
              <button appButton type="submit" [disabled]="saving()">
                {{ saving() ? 'Saving…' : isEdit() ? 'Save changes' : 'Create task' }}
              </button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
})
export class TaskForm implements ConfirmsDiscard {
  readonly projectId = input.required<string>();
  readonly taskId = input<string>();

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly dialog = inject(AppDialog);
  private readonly workspace = inject(WorkspaceState);

  protected readonly statuses = BOARD_STATUSES;
  protected readonly priorities = PRIORITIES;

  protected readonly form = inject(NonNullableFormBuilder).group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    description: [''],
    status: ['To Do' as (typeof BOARD_STATUSES)[number]],
    priority: ['Medium' as (typeof PRIORITIES)[number]],
    dueDate: [''],
    assigneeId: [''],
  });

  protected readonly members = signal<UserSummaryDto[]>([]);
  protected readonly labels = signal<LabelDto[]>([]);
  protected readonly selectedLabels = signal<ReadonlySet<string>>(new Set());
  protected readonly original = signal<TaskDto | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  private readonly serverErrors = signal<Record<string, string[]>>({});
  private labelsDirty = false;
  private saved = false;

  protected readonly isEdit = computed(() => !!this.taskId());

  private pickersLoadedFor = '';

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      if (projectId && this.pickersLoadedFor !== projectId) {
        this.pickersLoadedFor = projectId;
        untracked(() => void this.loadPickers(projectId));
      }
    });
    effect(() => {
      const taskId = this.taskId();
      untracked(() => {
        if (taskId) {
          this.form.controls.status.enable();
          void this.loadTask(taskId);
        } else {
          // Creation cannot choose a status — the platform starts tasks in To Do.
          this.form.controls.status.disable();
        }
      });
    });
  }

  confirmDiscard(): boolean | Promise<boolean> {
    if (this.saved || (!this.form.dirty && !this.labelsDirty)) return true;
    return this.dialog.confirm({
      title: 'Discard changes?',
      message: 'Your unsaved input will be lost.',
      confirmLabel: 'Discard',
      tone: 'danger',
    });
  }

  protected toggleLabel(labelId: string): void {
    this.labelsDirty = true;
    this.selectedLabels.update((current) => {
      const next = new Set(current);
      if (next.has(labelId)) next.delete(labelId);
      else next.add(labelId);
      return next;
    });
  }

  protected fieldError(name: 'title' | 'description' | 'dueDate' | 'assigneeId'): string | null {
    const control = this.form.controls[name];
    if (this.submitted() && control.errors) {
      if (control.errors['required']) return 'Title is required.';
      if (control.errors['maxlength']) return 'Keep the title under 200 characters.';
    }
    return this.serverErrors()[name]?.[0] ?? null;
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.formError.set(null);
    this.serverErrors.set({});
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    try {
      if (this.isEdit()) await this.saveEdit();
      else await this.saveCreate();
    } catch (error) {
      const problem = toUiProblem(error);
      this.serverErrors.set(problem.fieldErrors ?? {});
      this.formError.set(problem.fieldErrors ? null : problem.title);
    } finally {
      this.saving.set(false);
    }
  }

  private leaving = false;

  protected cancel(): void {
    if (this.leaving) return;
    this.leaving = true;
    // Editing returns to the task's detail; creating returns to the workspace.
    const taskId = this.taskId();
    const target = taskId ? [...this.backRoute(), 'tasks', taskId] : this.backRoute();
    void this.router.navigate(target).finally(() => (this.leaving = false));
  }

  private async saveCreate(): Promise<void> {
    const value = this.form.getRawValue();
    // The schema types every creation field as required-but-nullable; on the
    // wire, omitted fields take platform defaults — send only what was given.
    const body: Partial<CreateTaskRequest> & { title: string } = { title: value.title.trim() };
    if (this.form.controls.description.dirty && value.description.trim())
      body.description = value.description.trim();
    if (this.form.controls.priority.dirty) body.priority = value.priority;
    if (this.form.controls.dueDate.dirty && value.dueDate) body.dueDate = value.dueDate;
    if (this.form.controls.assigneeId.dirty && value.assigneeId) body.assigneeId = value.assigneeId;
    if (this.selectedLabels().size > 0) body.labelIds = [...this.selectedLabels()];

    const created = await this.api.invoke(apiV1ProjectsProjectIdTasksPost, {
      projectId: this.projectId(),
      body: body as CreateTaskRequest,
    });
    this.workspace.addTask(created);
    this.saved = true;
    await this.router.navigate(this.backRoute());
  }

  private async saveEdit(): Promise<void> {
    const before = this.original();
    if (!before) return;
    const value = this.form.getRawValue();
    const controls = this.form.controls;

    const body: PatchTaskRequest = {};
    if (controls.title.dirty) body.title = value.title.trim();
    if (controls.description.dirty) body.description = value.description.trim() || null;
    if (controls.status.dirty) body.status = value.status;
    if (controls.priority.dirty) body.priority = value.priority;
    if (controls.dueDate.dirty) body.dueDate = value.dueDate || null;
    if (controls.assigneeId.dirty) body.assigneeId = value.assigneeId || null;

    let latest = before;
    if (Object.keys(body).length > 0) {
      latest = await this.api.invoke(apiV1TasksTaskIdPatch, { taskId: before.id, body });
    }

    if (this.labelsDirty) {
      const beforeIds = new Set(before.labels.map((item) => item.id));
      const afterIds = this.selectedLabels();
      for (const id of afterIds) {
        if (!beforeIds.has(id)) {
          await this.api.invoke(apiV1TasksTaskIdLabelsLabelIdPut, {
            taskId: before.id,
            labelId: id,
          });
        }
      }
      for (const id of beforeIds) {
        if (!afterIds.has(id)) {
          await this.api.invoke(apiV1TasksTaskIdLabelsLabelIdDelete, {
            taskId: before.id,
            labelId: id,
          });
        }
      }
      latest = await this.api.invoke(apiV1TasksTaskIdGet, { taskId: before.id });
    }

    this.workspace.replaceTask(latest);
    this.saved = true;
    await this.router.navigate([...this.backRoute(), 'tasks', before.id]);
  }

  private backRoute(): string[] {
    return ['/projects', this.projectId()];
  }

  private async loadTask(taskId: string): Promise<void> {
    try {
      const current = await this.api.invoke(apiV1TasksTaskIdGet, { taskId });
      this.original.set(current);
      this.form.patchValue({
        title: current.title,
        description: current.description ?? '',
        status: current.status,
        priority: current.priority,
        dueDate: current.dueDate ?? '',
        assigneeId: current.assignee?.id ?? '',
      });
      this.form.markAsPristine();
      this.selectedLabels.set(new Set(current.labels.map((item) => item.id)));
      this.labelsDirty = false;
    } catch (error) {
      this.formError.set(toUiProblem(error).title);
    }
  }

  private async loadPickers(projectId: string): Promise<void> {
    try {
      const [membersPage, labelsPage] = await Promise.all([
        this.api.invoke(apiV1ProjectsProjectIdMembersGet, { projectId, page: 1, pageSize: 100 }),
        this.api.invoke(apiV1ProjectsProjectIdLabelsGet, { projectId, page: 1, pageSize: 100 }),
      ]);
      this.members.set((membersPage.items ?? []).map((member) => member.user));
      this.labels.set(labelsPage.items ?? []);
    } catch {
      // Pickers degrade to their defaults; the platform still validates.
    }
  }
}
