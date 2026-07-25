import { expect, test, type Page } from '@playwright/test';

/**
 * US4 journey: create (defaults + validation) → edit (dirty fields, labels,
 * clears) → audit rows → discard protection → delete with a named
 * confirmation — self-cleaning against the seeded live stack.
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

test.describe('US4 — create and edit tasks', () => {
  test('full lifecycle: create, edit, audit, discard guard, delete', async ({ page }, testInfo) => {
    await openFirstProject(page);
    const title = `E2E lifecycle ${testInfo.project.name} ${Date.now()}`;

    // Create: empty submit blocks inline; title-only creates with defaults.
    await page.getByTestId('new-task').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText('Title is required.')).toBeVisible();

    await page.getByTestId('form-title').fill(title);
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us4/form-${testInfo.project.name}.png`,
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const newCard = page.getByTestId('task-card').filter({ hasText: title }).first();
    await expect(newCard).toBeVisible(); // lands in To Do (the default mobile tab too)
    await expect(newCard).toContainText('Medium'); // platform default surfaced

    // Edit: dirty fields only — retitle, assign, due date, label.
    await newCard.locator('h3 a').click();
    const detail = page.getByRole('dialog');
    await detail.getByTestId('detail-edit').click();

    const editedTitle = `${title} v2`;
    await page.getByTestId('form-title').fill(editedTitle);
    await page.getByTestId('form-due').fill('2026-09-15');
    // Members are project-scoped — pick the first real one (FR-019).
    const assigneeSelect = page.getByTestId('form-assignee');
    await expect(assigneeSelect.locator('option').nth(1)).toBeAttached();
    const memberName = (await assigneeSelect.locator('option').nth(1).innerText()).trim();
    await assigneeSelect.selectOption({ label: memberName });
    const firstLabel = page.locator('input[data-testid^="form-label-"]').first();
    await firstLabel.check();
    await page.getByRole('button', { name: 'Save changes' }).click();

    // Back on the detail with fresh values.
    await expect(detail.getByRole('heading', { name: editedTitle })).toBeVisible();
    await expect(detail.getByText(memberName).first()).toBeVisible();
    await expect(detail.getByText('Sep 15, 2026')).toBeVisible();
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us4/edited-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // The audit trail records the field changes (drain load-more first).
    while ((await detail.getByTestId('activity-load-more').count()) > 0) {
      await detail.getByTestId('activity-load-more').click();
      await page.waitForTimeout(150);
    }
    await expect(
      detail.getByTestId('activity-entry').filter({ hasText: 'changed Title' }).first(),
    ).toBeVisible();
    await expect(
      detail.getByTestId('activity-entry').filter({ hasText: 'changed Assignee' }).first(),
    ).toBeVisible();

    // Clearing due date and assignee via explicit nulls (FR-018).
    await detail.getByTestId('detail-edit').click();
    await page.getByTestId('form-due').fill('');
    await page.getByTestId('form-assignee').selectOption('');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(detail.getByText('No due date')).toBeVisible();
    await expect(detail.getByText('Unassigned')).toBeVisible();

    // Discard protection: unsaved edits prompt before leaving (FR-021).
    await detail.getByTestId('detail-edit').click();
    await page.getByTestId('form-title').fill('This change will be discarded');
    await page.keyboard.press('Escape');
    await expect(page.getByText('Discard changes?')).toBeVisible();
    await page.getByTestId('confirm-cancel').click(); // stay on the form
    await expect(page.getByTestId('form-title')).toHaveValue('This change will be discarded');
    await page.keyboard.press('Escape');
    await page.getByTestId('confirm-accept').click(); // discard for real
    await expect(detail.getByRole('heading', { name: editedTitle })).toBeVisible();

    // Delete with a confirmation that names the task (FR-021) — cleans up.
    await detail.getByTestId('detail-delete').click();
    await expect(page.getByText(`Delete "${editedTitle}"?`)).toBeVisible();
    await page.getByTestId('confirm-accept').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('task-card').filter({ hasText: editedTitle })).toHaveCount(0);
  });
});
