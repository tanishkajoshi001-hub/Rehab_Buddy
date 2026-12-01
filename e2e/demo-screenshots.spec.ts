import { test, expect } from '@playwright/test';
import * as path from 'node:path';

test.describe('Mission 13 Hackathon Demo Walkthrough & Genuine Screenshots', () => {
  test('captures all 9 required demo screens cleanly and verifies safe Demo Reset restores baseline', async ({
    page,
  }) => {
    const outDir = path.join('test-results', 'demo-screenshots');

    // 1. Welcome / Language Selection
    await page.goto('/patient?mock=1');
    await expect(page.getByTestId('screen-p01-language')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '01-welcome-language.png'), fullPage: true });
    await page.getByTestId('p01-language-continue').click();
    await page.getByTestId('p01-welcome-continue').click();

    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-share').click();
    await page.getByTestId('p02-continue').click();

    // 2. Patient Exercise Plan
    await expect(page.getByTestId('screen-p03-plan')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '02-patient-plan.png'), fullPage: true });
    await page.getByTestId('select-exercise-elbow_flexion_extension_rep').click();

    await page.getByTestId('pre-pain-value-2').click();
    await page.getByTestId('p04-submit-pain').click();

    // 3. Camera Setup (Mock / Demo Simulator)
    await expect(page.getByTestId('screen-p05-camera-setup')).toBeVisible();
    await page.getByTestId('p05-start-camera-setup').click();
    await expect(page.getByTestId('p05-begin-exercise')).toBeEnabled();
    await page.screenshot({ path: path.join(outDir, '03-demo-sim-camera-setup.png'), fullPage: true });
    await page.getByTestId('p05-begin-exercise').click();

    // 4. Active Exercise
    await expect(page.getByTestId('screen-p06-active-session')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '04-demo-sim-active-exercise.png'), fullPage: true });

    // 5. Incorrect Feedback State
    await page.getByTestId('p06-demo-out-of-range').click();
    await page.screenshot({ path: path.join(outDir, '05-demo-sim-feedback-incorrect.png'), fullPage: true });

    // 6. Correct Feedback State
    await page.getByTestId('p06-demo-advance').click();
    await expect(page.getByTestId('p06-rep-counter')).toContainText('1 / 10');
    await page.screenshot({ path: path.join(outDir, '06-demo-sim-feedback-correct.png'), fullPage: true });

    // Complete goal -> Post pain -> Summary -> Progress
    await page.getByTestId('p06-demo-goal-complete').click();
    await page.getByTestId('p07-proceed-post-pain').click();
    await page.getByTestId('post-pain-value-3').click();
    await page.getByTestId('p08-submit-pain').click();

    // 7. Session Summary
    await expect(page.getByTestId('screen-p09-summary')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '07-demo-sim-session-summary.png'), fullPage: true });

    // 8. Patient Progress
    await page.getByTestId('p09-view-progress').click();
    await expect(page.getByTestId('screen-p10-progress')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '08-demo-sim-patient-progress.png'), fullPage: true });

    // 9. Doctor Workspace + Safe Demo Reset verification
    await page.goto('/doctor');
    await expect(page.getByTestId('doctor-workspace')).toBeVisible();
    await page.getByTestId('doctor-pain-threshold-input').fill('5');
    await page.getByTestId('doctor-save-plan-button').click();
    await expect(page.getByTestId('doctor-save-success')).toBeVisible();
    await page.screenshot({ path: path.join(outDir, '09-demo-doctor-workspace.png'), fullPage: true });

    await page.getByTestId('doctor-reset-demo-button').click();
    await expect(page.getByTestId('doctor-pain-threshold-input')).toHaveValue('7');
    await expect(page.getByTestId('doctor-save-success')).toContainText('restored to deterministic initial state');
  });
});
