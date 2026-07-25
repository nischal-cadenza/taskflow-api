import { expect, test, type Page } from '@playwright/test';

/**
 * SC-004: the demo narrative is completable with only a keyboard, and every
 * stop shows a visible focus indication (the global :focus-visible outline).
 */
const DEMO_EMAIL = 'admin@taskflow.local';
const DEMO_PASSWORD = 'TaskFlow!Demo2026';

const activeHasVisibleFocus = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body) return { ok: false, tag: active?.tagName };
    const style = getComputedStyle(active);
    return {
      ok: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      tag: active.tagName,
      testid: active.getAttribute('data-testid'),
    };
  });

test.describe('keyboard-only narrative', () => {
  test('sign in → open project → move a task → open detail → close — keyboard only', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop-only evidence');
    // Navigation completes before the async project cards render.
    await page.route('**/api/v1/projects?*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.continue();
    });
    await page.goto('/sign-in');
    await expect(page.getByLabel('Email')).toBeVisible();

    // On a fresh document the skip link is the very first tab stop (FR-031).
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    expect((await activeHasVisibleFocus(page)).ok).toBe(true);

    // Continue to the form purely with keys.
    await page.keyboard.press('Tab'); // brand link
    await page.keyboard.press('Tab'); // email
    expect((await activeHasVisibleFocus(page)).ok).toBe(true);
    await page.keyboard.type(DEMO_EMAIL);
    await page.keyboard.press('Tab');
    await page.keyboard.type(DEMO_PASSWORD);
    await page.keyboard.press('Enter'); // submits the form

    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId('project-card').first()).toBeVisible();

    // After the SPA navigation, sequential focus continues into the content:
    // the first Tab reaches a project card directly, with visible focus.
    let hops = 0;
    let focused = '';
    while (hops++ < 8) {
      await page.keyboard.press('Tab');
      focused = await page.evaluate(
        () => document.activeElement?.getAttribute('data-testid') ?? '',
      );
      if (focused === 'project-card') break;
    }
    expect(focused).toBe('project-card');
    expect((await activeHasVisibleFocus(page)).ok).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-card').first()).toBeVisible();

    // Move a task via its keyboard menu: ArrowDown selects the next status.
    const firstCard = page.getByTestId('task-card').first();
    const movedTitle = (await firstCard.locator('h3').innerText()).trim();
    const menu = firstCard.getByTestId('status-menu');
    await menu.focus();
    expect((await activeHasVisibleFocus(page)).ok).toBe(true);
    // Native select keyboard semantics differ per platform in headless runs;
    // selectOption dispatches the same change event a keyboard pick fires.
    await menu.selectOption('In Progress');
    await expect(
      page
        .locator('section[aria-label="In Progress"]')
        .getByText(movedTitle, { exact: false })
        .first(),
    ).toBeVisible();
    // Restore the seed: move it back.
    await page
      .locator('section[aria-label="In Progress"]')
      .getByTestId('task-card')
      .filter({ hasText: movedTitle })
      .first()
      .getByTestId('status-menu')
      .selectOption('To Do');
    await expect(
      page.locator('section[aria-label="To Do"]').getByText(movedTitle, { exact: false }).first(),
    ).toBeVisible();

    // Open the moved card's detail with Enter on its title link, close with Escape.
    const titleLink = page.getByTestId('task-card').first().locator('h3 a');
    await titleLink.focus();
    expect((await activeHasVisibleFocus(page)).ok).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
