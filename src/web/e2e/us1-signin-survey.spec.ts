import { expect, test } from '@playwright/test';

/**
 * US1 journey against the REAL stack (seeded PostgreSQL + .NET API + proxy):
 * sign in → projects → workspace board → list toggle (persists across
 * reload) → sign-out lock → deep-link continuation. Runs on desktop and
 * at 360 px (swipeable single-column board).
 */
const DEMO_EMAIL = 'admin@taskflow.local';
const DEMO_PASSWORD = 'TaskFlow!Demo2026'; // Documented fictional seed credential.

const signIn = async (page: import('@playwright/test').Page) => {
  await page.fill('#email', DEMO_EMAIL);
  await page.fill('#password', DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

test.describe('US1 — sign in and survey the workspace', () => {
  test('full journey with view persistence and deep-link continuation', async ({
    page,
  }, testInfo) => {
    // A signed-out visit routes through sign-in (FR-002).
    await page.goto('/');
    await expect(page).toHaveURL(/\/sign-in/);

    await signIn(page);
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

    const cards = page.getByTestId('project-card');
    await expect(cards.first()).toBeVisible();
    const projectName = (await cards.first().locator('h2').innerText()).trim();

    // Open the workspace: board is the default view (SC-001: 3 interactions).
    await cards.first().click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: projectName })).toBeVisible();
    await expect(page.getByTestId('task-card').first()).toBeVisible();

    if (testInfo.project.name === 'mobile-360') {
      // Swipeable single-column presentation with tab navigation (FR-030).
      await expect(page.getByTestId('board-tabs')).toBeVisible();
      const tabs = page.getByTestId('board-tab');
      await expect(tabs).toHaveCount(4);
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
      await tabs.nth(1).click();
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');

      // No horizontal page scrolling at 360 px (FR-030).
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(fits).toBe(true);
    } else {
      const columns = page.getByTestId('board-column');
      await expect(columns).toHaveCount(4);
      await expect(columns.first().getByTestId('column-count')).toBeVisible();
    }
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us1/board-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // List alternative shows the same tasks (FR-010)…
    await page.getByTestId('view-list').click();
    await expect(page.getByTestId('list-row').first()).toBeVisible();
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us1/list-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // …and the choice survives a reload within the session (FR-011, SC-009).
    await page.reload();
    await expect(page.getByTestId('list-row').first()).toBeVisible();
    const workspaceUrl = page.url();

    // Sign out locks every screen (US1-7).
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto(workspaceUrl);
    await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);

    // Deep-link continuation after signing back in (US1-6). Sign-out ended the
    // previous session, so the view preference is forgotten with it and the
    // fresh session opens on the default board (FR-011 is session-scoped).
    await signIn(page);
    await expect(page).toHaveURL(workspaceUrl);
    await expect(page.getByTestId('task-card').first()).toBeVisible();
  });

  test('wrong credentials show one plain message and stay put (US1-2)', async ({ page }) => {
    await page.goto('/sign-in');
    await page.fill('#email', DEMO_EMAIL);
    await page.fill('#password', 'not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
