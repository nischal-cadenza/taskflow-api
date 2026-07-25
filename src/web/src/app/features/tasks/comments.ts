import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';

import type { CommentDto } from '../../platform/api/generated/models/comment-dto';
import { SessionStore } from '../../platform/auth/session-store';
import { hasMore } from '../../platform/state/async-state';
import { ButtonDirective } from '../../design-system/button';
import { AppDialog } from '../../design-system/dialog';
import { SkeletonComponent } from '../../design-system/skeleton';
import { TaskDetailState } from './task-detail-state';

const MAX_COMMENT_LENGTH = 2000;

/**
 * The comment thread (FR-023): oldest-first, author-only editing, deletion
 * per the platform matrix (author, project owner, or administrator) behind a
 * confirmation. Failed writes keep the input (US5).
 */
@Component({
  selector: 'app-comments',
  imports: [DatePipe, ButtonDirective, SkeletonComponent],
  template: `
    <section aria-labelledby="comments-heading" class="flex flex-col gap-3">
      <h3 id="comments-heading" class="text-sm font-semibold text-ink">
        Comments
        @if (detail.comments().totalCount > 0) {
          <span class="font-normal text-ink-faint">({{ detail.comments().totalCount }})</span>
        }
      </h3>

      @switch (detail.comments().status) {
        @case ('loading') {
          <app-skeleton class="h-16" />
        }
        @case ('error') {
          <div class="rounded-card border border-danger/30 bg-danger-soft p-3 text-center">
            <p class="text-xs text-danger">{{ detail.comments().problem?.title }}</p>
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
          @if (detail.comments().items.length === 0) {
            <p
              class="rounded-card border border-dashed border-line-strong px-3 py-5 text-center text-xs text-ink-faint"
            >
              No comments yet — start the conversation.
            </p>
          } @else {
            <ul class="flex flex-col gap-3">
              @for (item of detail.comments().items; track item.id) {
                <li data-testid="comment" class="rounded-card border border-line bg-surface p-3">
                  <div class="flex items-center justify-between gap-2 text-xs text-ink-faint">
                    <span class="flex items-center gap-1.5">
                      <span
                        class="grid size-5 place-items-center rounded-pill bg-accent-soft text-[10px] font-semibold text-accent-strong"
                        aria-hidden="true"
                      >
                        {{ initialsOf(item.author.displayName) }}
                      </span>
                      <span class="font-medium text-ink">{{ item.author.displayName }}</span>
                      {{ item.createdAtUtc | date: 'MMM d, h:mm a' }}
                      @if (item.isEdited) {
                        <span
                          class="rounded-pill bg-sunken px-1.5 py-0.5 text-[10px] text-ink-muted"
                          >Edited</span
                        >
                      }
                    </span>
                    <span class="flex items-center gap-1">
                      @if (canEdit(item) && editingId() !== item.id) {
                        <button
                          data-testid="comment-edit"
                          appButton
                          variant="subtle"
                          size="sm"
                          type="button"
                          (click)="startEdit(item)"
                        >
                          Edit
                        </button>
                      }
                      @if (canDelete(item)) {
                        <button
                          data-testid="comment-delete"
                          appButton
                          variant="subtle"
                          size="sm"
                          type="button"
                          (click)="remove(item)"
                        >
                          Delete
                        </button>
                      }
                    </span>
                  </div>

                  @if (editingId() === item.id) {
                    <div class="mt-2 flex flex-col gap-2">
                      <textarea
                        rows="3"
                        [attr.maxlength]="maxLength"
                        class="w-full rounded-ctl border border-line-strong bg-surface p-2 text-sm text-ink"
                        aria-label="Edit comment"
                        [value]="editDraft()"
                        (input)="editDraft.set($any($event.target).value)"
                      ></textarea>
                      <div class="flex justify-end gap-2">
                        <button
                          appButton
                          variant="ghost"
                          size="sm"
                          type="button"
                          (click)="cancelEdit()"
                        >
                          Cancel
                        </button>
                        <button
                          data-testid="comment-save"
                          appButton
                          size="sm"
                          type="button"
                          (click)="saveEdit(item)"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  } @else {
                    <p class="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                      {{ item.body }}
                    </p>
                  }
                </li>
              }
            </ul>
            @if (canLoadMore()) {
              <button
                data-testid="comments-load-more"
                appButton
                variant="subtle"
                size="sm"
                type="button"
                (click)="loadMore()"
              >
                Load older comments ({{ detail.comments().items.length }} of
                {{ detail.comments().totalCount }})
              </button>
            }
          }
        }
      }

      <form (submit)="$event.preventDefault(); add()" class="flex flex-col gap-2">
        <label for="new-comment" class="sr-only">Add a comment</label>
        <textarea
          id="new-comment"
          rows="2"
          [attr.maxlength]="maxLength"
          placeholder="Add a comment…"
          class="w-full rounded-ctl border border-line-strong bg-surface p-2 text-sm text-ink placeholder:text-ink-faint"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
        ></textarea>
        @if (draftError(); as message) {
          <p class="text-xs text-danger" role="alert">{{ message }}</p>
        }
        @if (detail.commentProblem(); as problem) {
          <p class="text-xs text-danger" role="alert">
            {{ problem.title }} Your text is still here — try again.
          </p>
        }
        <div class="flex justify-end">
          <button appButton size="sm" type="submit" [disabled]="posting()">
            {{ posting() ? 'Posting…' : 'Comment' }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class Comments {
  protected readonly detail = inject(TaskDetailState);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(AppDialog);

  /** The project owner's id, provided by the detail panel (permission matrix). */
  readonly ownerId = input<string>();

  protected readonly maxLength = MAX_COMMENT_LENGTH;
  protected readonly draft = signal('');
  protected readonly draftError = signal<string | null>(null);
  protected readonly posting = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly editDraft = signal('');

  protected canEdit(item: CommentDto): boolean {
    return item.author.id === this.session.user()?.id;
  }

  protected canDelete(item: CommentDto): boolean {
    const me = this.session.user();
    if (!me) return false;
    return item.author.id === me.id || this.ownerId() === me.id || me.role === 'Admin';
  }

  protected async add(): Promise<void> {
    const body = this.draft().trim();
    if (!body) {
      this.draftError.set("A comment can't be empty.");
      return;
    }
    this.draftError.set(null);
    this.posting.set(true);
    try {
      if (await this.detail.addComment(body)) this.draft.set('');
    } finally {
      this.posting.set(false);
    }
  }

  protected startEdit(item: CommentDto): void {
    this.editingId.set(item.id);
    this.editDraft.set(item.body);
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.editDraft.set('');
  }

  protected async saveEdit(item: CommentDto): Promise<void> {
    const body = this.editDraft().trim();
    if (!body) return;
    if (await this.detail.updateComment(item.id, body)) this.cancelEdit();
  }

  protected async remove(item: CommentDto): Promise<void> {
    const confirmed = await this.dialog.confirm({
      title: 'Delete comment?',
      message: 'This comment will be permanently removed.',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (confirmed) void this.detail.deleteComment(item.id);
  }

  protected retry(): void {
    void this.detail.loadComments();
  }

  protected canLoadMore(): boolean {
    return hasMore(this.detail.comments());
  }

  protected loadMore(): void {
    void this.detail.loadComments(this.detail.comments().page + 1);
  }

  protected initialsOf(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }
}
