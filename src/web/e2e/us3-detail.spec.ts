import { expect, test, type Page } from '@playwright/test';

/**
 * US3 journey: deep-linkable detail panel with fields, comments (add →
 * edit-own → delete-own with confirmation), and the audit trail — against
 * the seeded live stack, leaving the data as it was found.
 */
const DEMO_EMAIL = 'admin@taskflow.local';
const DEMO_PASSWORD = 'TaskFlow!Demo2026';

const openFirstProject = async (page: Page) => {
  await page.goto('/');
  await page.fill('#email', DEMO_EMAIL);
  await page.fill('#password', DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByTestId('project-card').first().click();
  await expect(page.getByTestId('task-card').first()).toBeVisible();
};

test.describe('US3 — inspect a task in detail', () => {
  test('detail panel: fields, deep link, comment lifecycle, activity, close', async ({
    page,
  }, testInfo) => {
    await openFirstProject(page);

    // Open the detail via the card's title link.
    const card = page.getByTestId('task-card').first();
    const title = (await card.locator('h3').innerText()).trim();
    await card.locator('h3 a').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/tasks\/[0-9a-f-]{36}$/);
    await expect(dialog.getByRole('heading', { name: title })).toBeVisible();
    await expect(dialog.locator('dt').filter({ hasText: 'Priority' })).toBeVisible();
    await expect(dialog.locator('dt').filter({ hasText: 'Assignee' })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Description' })).toBeVisible();

    // The audit trail renders (oldest entry is the creation record).
    await expect(dialog.getByTestId('activity-entry').first()).toContainText(/created this task/i);

    // Comment lifecycle: add → edited marker → delete (confirmation) — self-cleaning.
    const commentText = `E2E demo comment ${testInfo.project.name}`;
    await dialog.locator('#new-comment').fill(commentText);
    await dialog.getByRole('button', { name: 'Comment' }).click();
    // The thread is oldest-first, so the fresh comment is the last item.
    const myComment = dialog.getByTestId('comment').last();
    await expect(myComment).toContainText(commentText);
    await expect(myComment).toContainText('Ada Admin');

    await myComment.getByTestId('comment-edit').click();
    await myComment.locator('textarea').fill(`${commentText} — revised`);
    await myComment.getByTestId('comment-save').click();
    await expect(myComment).toContainText('revised');
    await expect(myComment).toContainText('Edited');

    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us3/detail-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // Edit is author-only: any comment by someone else offers no edit control.
    const foreign = dialog.getByTestId('comment').filter({ hasNotText: 'Ada Admin' }).first();
    if ((await foreign.count()) > 0) {
      await expect(foreign.getByTestId('comment-edit')).toHaveCount(0);
    }

    // Delete with confirmation (FR-023) — restores the seeded thread.
    await myComment.getByTestId('comment-delete').click();
    await expect(page.getByText('Delete comment?')).toBeVisible();
    await page.getByTestId('confirm-accept').click();
    await expect(dialog.getByTestId('comment').filter({ hasText: 'revised' })).toHaveCount(0);

    // Deep link: a straight reload reopens the same task detail (FR-007).
    const detailUrl = page.url();
    await page.reload();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('heading', { name: title })).toBeVisible();
    expect(page.url()).toBe(detailUrl);

    // Escape returns to the workspace (US3-1 close affordance).
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  });
});
