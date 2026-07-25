import { expect, test, type Page } from '@playwright/test';

/**
 * US2 journey: search, stacked single-select filters, filtered-empty with
 * clear, board collapse under a status filter, drag + keyboard status moves
 * that survive a full reload — all against the seeded live stack.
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

test.describe('US2 — find and triage tasks', () => {
  test('search, stacked filters, filtered-empty, and board collapse', async ({
    page,
  }, testInfo) => {
    await openFirstProject(page);

    // Live search narrows and shows as a removable chip (US2-1).
    await page.getByTestId('filter-search').fill('audit');
    await expect(page.getByTestId('filter-chip')).toHaveCount(1);
    await expect(page.getByTestId('filter-chip').first()).toContainText('audit');
    const firstMatch = page.getByTestId('task-card').first();
    await expect(firstMatch).toBeVisible();
    await expect(firstMatch.locator('h3')).toContainText(/audit/i);

    // Stack a second and third dimension (US2-2).
    await page.getByTestId('filter-priority').selectOption('High');
    await page.getByTestId('filter-overdue').check();
    await expect(page.getByTestId('filter-chip')).toHaveCount(3);
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us2/filters-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // Filtered-empty is a designed state with a clear action, not an error (US2-3).
    await page.getByTestId('filter-search').fill('zzz-nothing-matches-this');
    await expect(page.getByTestId('filter-chip').first()).toContainText('zzz');
    await page.getByTestId('view-list').click();
    await expect(page.getByText('No tasks match')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByTestId('filter-chip')).toHaveCount(0);
    await expect(page.getByTestId('list-row').first()).toBeVisible();

    // Sorting by due date via the header control (US2-7).
    await page.getByTestId('sort-dueDate').click();
    await expect(
      page.locator('th[aria-sort="ascending"] [data-testid="sort-dueDate"]'),
    ).toBeVisible();
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us2/list-sorted-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // Uniform filters: a status filter collapses the board to one column (clarification).
    await page.getByTestId('view-board').click();
    await page.getByTestId('filter-status').selectOption('In Review');
    await expect(page.getByTestId('board-column')).toHaveCount(1);
    await expect(page.getByTestId('board-column').first()).toContainText('In Review');
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us2/collapsed-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // One-step clear restores all four columns.
    await page.getByTestId('filter-chip').first().getByRole('button').click();
    await expect(page.getByTestId('board-column')).toHaveCount(4);
  });

  test('status moves persist across reload — drag on desktop, menu everywhere (US2-4/5)', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile-360';
    const waitForStatus = (status: string) =>
      page.waitForResponse(
        (response) =>
          response.request().method() === 'PATCH' &&
          response.url().includes('/api/v1/tasks/') &&
          response.request().postDataJSON().status === status &&
          response.ok(),
      );
    // On mobile only one column is visible at a time — bring a status forward.
    const showColumn = async (status: string) => {
      if (isMobile) await page.getByTestId('board-tab').filter({ hasText: status }).click();
    };

    await openFirstProject(page);

    const todoColumn = page.locator('section[aria-label="To Do"]');
    const reviewColumn = page.locator('section[aria-label="In Review"]');
    const card = todoColumn.getByTestId('task-card').first();
    await expect(card).toBeVisible();
    const title = (await card.locator('h3').innerText()).trim();

    const moved = waitForStatus('In Review');
    if (isMobile) {
      // Keyboard-equivalent control (FR-015): the per-card status menu.
      await card.getByTestId('status-menu').selectOption('In Review');
      await showColumn('In Review');
    } else {
      // Drag the card into In Review (CDK drag: press, exceed threshold, glide, drop).
      const source = await card.boundingBox();
      const target = await reviewColumn.locator('ul').boundingBox();
      expect(source && target).toBeTruthy();
      const grabX = source!.x + source!.width / 2;
      const grabY = source!.y + source!.height - 12; // assignee row — no nested controls
      await page.mouse.move(grabX, grabY);
      await page.mouse.down();
      await page.waitForTimeout(100);
      await page.mouse.move(grabX + 10, grabY + 5, { steps: 3 });
      await page.waitForTimeout(50);
      await page.mouse.move(target!.x + target!.width / 2, target!.y + 30, { steps: 20 });
      await page.waitForTimeout(100);
      await page.mouse.up();
    }
    await moved;

    await expect(reviewColumn.getByText(title, { exact: false }).first()).toBeVisible();

    // Durable across a full reload (US2-4).
    await page.reload();
    await expect(page.getByTestId('task-card').first()).toBeVisible();
    await showColumn('In Review');
    await expect(
      page.locator('section[aria-label="In Review"]').getByText(title, { exact: false }).first(),
    ).toBeVisible();
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us2/moved-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // Move it back with the keyboard-accessible menu (also restores the seed).
    const movedCard = page
      .locator('section[aria-label="In Review"]')
      .getByTestId('task-card')
      .filter({ hasText: title })
      .first();
    const restored = waitForStatus('To Do');
    await movedCard.getByTestId('status-menu').selectOption('To Do');
    await restored;
    await showColumn('To Do');
    await expect(
      page.locator('section[aria-label="To Do"]').getByText(title, { exact: false }).first(),
    ).toBeVisible();
  });
});
