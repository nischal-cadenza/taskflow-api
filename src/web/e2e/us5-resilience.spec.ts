import { expect, test, type Page } from '@playwright/test';

/**
 * US5 journey: forced session expiry with return-to-place, concealment for
 * dead addresses, an API outage with recovery via retry, and failed saves
 * that never lose input — against the live stack, with outages simulated by
 * request interception so the real backend stays untouched.
 */
const DEMO_EMAIL = 'admin@taskflow.local';
const DEMO_PASSWORD = 'TaskFlow!Demo2026';

const signIn = async (page: Page) => {
  await page.fill('#email', DEMO_EMAIL);
  await page.fill('#password', DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

test.describe('US5 — trust the client when things go wrong', () => {
  test('expired session mid-use: notice, re-sign-in, return to place (US5-1)', async ({ page }) => {
    await page.goto('/');
    await signIn(page);
    await page.getByTestId('project-card').first().click();
    await expect(page.getByTestId('task-card').first()).toBeVisible();
    const workspaceUrl = page.url();

    // Corrupt the stored token: the next platform call is rejected (reactive).
    await page.evaluate(() => {
      const raw = sessionStorage.getItem('taskflow.session');
      if (raw) {
        const session = JSON.parse(raw) as { accessToken: string };
        session.accessToken = 'expired-token';
        sessionStorage.setItem('taskflow.session', JSON.stringify(session));
      }
    });
    await page.reload();

    await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);
    await expect(page.getByText(/session has ended/i)).toBeVisible();

    await signIn(page);
    await expect(page).toHaveURL(workspaceUrl);
    await expect(page.getByTestId('task-card').first()).toBeVisible();
  });

  test('missing project and task addresses conceal existence (US5-2, FR-028)', async ({ page }) => {
    await page.goto('/');
    await signIn(page);
    await expect(page.getByTestId('project-card').first()).toBeVisible();

    await page.goto('/projects/00000000-0000-7000-8000-000000000000');
    await expect(page.getByText("This project isn't available")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to projects' })).toBeVisible();

    // A completely unknown address gets the same treatment.
    await page.goto('/definitely/not/a/screen');
    await expect(page.getByText("This page isn't available")).toBeVisible();
  });

  test('service outage shows a retryable error; retry recovers (US5-3)', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await signIn(page);
    await expect(page.getByTestId('project-card').first()).toBeVisible();

    // Simulate the API going down for the projects list only.
    await page.route('**/api/v1/projects?*', (route) => route.abort('connectionrefused'));
    await page.reload();

    await expect(page.getByText(/can.t reach taskflow/i)).toBeVisible();
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    await page.screenshot({
      path: `../../specs/002-taskflow-web/evidence/us5/outage-${testInfo.project.name}.png`,
      fullPage: true,
    });

    // Service restored: retry succeeds without a full restart.
    await page.unroute('**/api/v1/projects?*');
    await retry.click();
    await expect(page.getByTestId('project-card').first()).toBeVisible();
  });

  test('a failed save keeps the input and succeeds on retry (US5-4)', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await signIn(page);
    await page.getByTestId('project-card').first().click();
    await page.getByTestId('task-card').first().locator('h3 a').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const text = `US5 resilience ${testInfo.project.name} ${Date.now()}`;
    await page.route('**/api/v1/tasks/*/comments', (route) =>
      route.request().method() === 'POST' ? route.abort('connectionrefused') : route.continue(),
    );
    await dialog.locator('#new-comment').fill(text);
    await dialog.getByRole('button', { name: 'Comment' }).click();

    await expect(dialog.getByText(/your text is still here/i)).toBeVisible();
    await expect(dialog.locator('#new-comment')).toHaveValue(text);

    await page.unroute('**/api/v1/tasks/*/comments');
    await dialog.getByRole('button', { name: 'Comment' }).click();
    const posted = dialog.getByTestId('comment').last();
    await expect(posted).toContainText(text);

    // Clean up the seeded thread.
    await posted.getByTestId('comment-delete').click();
    await page.getByTestId('confirm-accept').click();
    await expect(dialog.getByTestId('comment').filter({ hasText: text })).toHaveCount(0);
  });
});
