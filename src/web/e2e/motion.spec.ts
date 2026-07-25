import { expect, test } from '@playwright/test';

/**
 * FR-031: all motion honors prefers-reduced-motion — the global kill switch
 * collapses animation and transition durations to imperceptible values.
 */
test.describe('reduced motion', () => {
  test('animations collapse when the user prefers reduced motion', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop-only evidence');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/sign-in');
    await page.fill('#email', 'admin@taskflow.local');
    await page.fill('#password', 'TaskFlow!Demo2026');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByTestId('project-card').first().click();
    await expect(page.getByTestId('task-card').first()).toBeVisible();

    const durations = await page.evaluate(() => {
      const probe = document.querySelector('[data-testid="task-card"]') as HTMLElement;
      const style = getComputedStyle(probe);
      return {
        transition: style.transitionDuration,
        matchesReduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    });

    expect(durations.matchesReduce).toBe(true);
    // The global rule forces 0.01ms on everything.
    expect(parseFloat(durations.transition)).toBeLessThanOrEqual(0.001);
  });
});
