import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * SC-001/003/009 evidence: measured wall-clock timings for the demo-critical
 * interactions at seeded volume, written to the feature's evidence folder.
 * Bounds are the spec's ceilings; local runs land far below them.
 */
test.describe('performance evidence', () => {
  test('sign-in→board, filter reflect, and reload timings stay inside spec ceilings', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop-only evidence');
    const timings: Record<string, number> = {};

    await page.goto('/sign-in');
    await page.fill('#email', 'admin@taskflow.local');
    await page.fill('#password', 'TaskFlow!Demo2026');

    let start = performance.now();
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByTestId('project-card').first().waitFor();
    timings['signInToProjects'] = performance.now() - start;

    start = performance.now();
    await page.getByTestId('project-card').first().click();
    await page.getByTestId('task-card').first().waitFor();
    timings['openProjectToBoard'] = performance.now() - start;

    start = performance.now();
    await page.getByTestId('filter-search').fill('audit');
    await page.getByTestId('filter-chip').first().waitFor();
    await page.getByTestId('task-card').first().waitFor();
    timings['searchReflected'] = performance.now() - start;
    await page.getByTestId('filter-clear-all').click();

    start = performance.now();
    await page.reload();
    await page.getByTestId('task-card').first().waitFor();
    timings['reloadToRestoredView'] = performance.now() - start;

    // SC-001: ≤2s per step; SC-003: interactions reflect ≤1s (search includes
    // the 300ms debounce); SC-009: reload ≤2s.
    expect(timings['signInToProjects']).toBeLessThan(2000);
    expect(timings['openProjectToBoard']).toBeLessThan(2000);
    expect(timings['searchReflected']).toBeLessThan(1300);
    expect(timings['reloadToRestoredView']).toBeLessThan(2000);

    const evidenceDir = '../../specs/002-taskflow-web/evidence';
    mkdirSync(evidenceDir, { recursive: true });
    writeFileSync(
      `${evidenceDir}/performance.md`,
      [
        '# Performance evidence (SC-001 / SC-003 / SC-009)',
        '',
        `Measured ${new Date().toISOString()} on the seeded dataset (~240 tasks), dev server, desktop viewport.`,
        '',
        '| Interaction | Measured | Spec ceiling |',
        '|---|---|---|',
        `| Sign-in → projects visible | ${Math.round(timings['signInToProjects'])} ms | 2000 ms (SC-001) |`,
        `| Open project → board cards visible | ${Math.round(timings['openProjectToBoard'])} ms | 2000 ms (SC-001) |`,
        `| Search term → filtered board (incl. 300 ms debounce) | ${Math.round(timings['searchReflected'])} ms | 1300 ms (SC-003 + debounce) |`,
        `| Full reload → restored signed-in view | ${Math.round(timings['reloadToRestoredView'])} ms | 2000 ms (SC-009) |`,
        '',
        'Produced by `e2e/perf.spec.ts` against the real API + PostgreSQL.',
      ].join('\n'),
    );
  });
});
