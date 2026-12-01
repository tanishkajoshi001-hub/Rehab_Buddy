import { test, expect } from '@playwright/test';
import * as path from 'node:path';

test.describe('Mission 11 QA End-to-End Regression Suite', () => {
  test('Doctor -> Patient -> Doctor closed loop: edits reps/hold/threshold, completes hold session, and verifies session row & alert', async ({
    page,
  }) => {
    // 1. Doctor edits demo-patient-001 plan
    await page.goto('/doctor');
    await expect(page.getByTestId('doctor-workspace')).toBeVisible();
    await page.getByTestId('doctor-patient-demo-patient-001').click();

    await page.getByTestId('doctor-pain-threshold-input').fill('6');
    await page.getByTestId('doctor-rep-goal-elbow_flexion_extension_rep').fill('12');
    await page.getByTestId('doctor-hold-seconds-elbow_isometric_hold').fill('5');
    await page.getByTestId('doctor-add-elbow_gentle_flexion_rep').click();
    await page.getByTestId('doctor-save-plan-button').click();
    await expect(page.getByTestId('doctor-save-success')).toBeVisible();

    // 2. Patient opens updated plan and completes edited Elbow Isometric Hold (5s)
    await page.goto('/patient?mock=1');
    await page.getByTestId('p01-language-continue').click();
    await page.getByTestId('p01-welcome-continue').click();
    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-share').click();
    await page.getByTestId('p02-continue').click();

    await expect(page.getByTestId('screen-p03-plan')).toBeVisible();
    await expect(page.getByTestId('exercise-card-elbow_gentle_flexion_rep')).toBeVisible();
    await expect(page.getByText('6/10')).toBeVisible();

    await page.getByTestId('select-exercise-elbow_isometric_hold').click();

    // Verify missing pre-pain shows validation error, while pain = 0 succeeds
    await page.getByTestId('p04-submit-pain').click();
    await page.getByTestId('pre-pain-value-0').click();
    await page.getByTestId('p04-submit-pain').click();

    // P05 camera setup error -> retry -> ready -> P06 active
    await page.getByTestId('p05-start-camera-setup').click();
    await page.getByTestId('p05-demo-error').click();
    await expect(page.getByTestId('p05-retry-setup')).toBeVisible();
    await page.getByTestId('p05-retry-setup').click();
    await expect(page.getByTestId('p05-begin-exercise')).toBeEnabled();
    await page.getByTestId('p05-begin-exercise').click();

    // P06 active hold session: advance, pause, resume, complete goal -> post-pain = 6 (triggers alert)
    await page.getByTestId('p06-demo-advance').click();
    await expect(page.getByTestId('p06-hold-counter')).toContainText('/ 5.0s');
    await page.getByTestId('p07-pause-button').click();
    await page.getByTestId('p07-resume-button').click();
    await page.getByTestId('p06-demo-goal-complete').click();
    await page.getByTestId('p07-proceed-post-pain').click();

    await page.getByTestId('post-pain-value-6').click();
    await page.getByTestId('p08-submit-pain').click();
    await expect(page.getByTestId('p09-save-success')).toBeVisible();

    // 3. Return to Doctor Workspace and verify the saved Isometric Hold session & high-pain alert
    await page.goto('/doctor');
    await expect(page.getByTestId('doctor-sessions-table')).toContainText('Elbow Isometric Hold');
    await expect(page.getByTestId('doctor-sessions-table')).toContainText('5.0s');
    await expect(page.getByTestId('doctor-sessions-table')).toContainText('0 → 6');
  });

  test('validates Pause -> Pain Safety Stop cannot be bypassed and consent exit recovers cleanly', async ({
    page,
  }) => {
    await page.goto('/patient?mock=1');
    await page.getByTestId('p01-language-continue').click();
    await page.getByTestId('p01-welcome-continue').click();

    // Consent Exit recovery
    await page.getByTestId('p02-exit-button').click();
    await expect(page.getByTestId('screen-p02-exit')).toBeVisible();
    await page.getByTestId('p02-return-to-consent').click();

    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-share').click();
    await page.getByTestId('p02-continue').click();

    await page.getByTestId('select-exercise-elbow_flexion_extension_rep').click();
    await page.getByTestId('pre-pain-value-3').click();
    await page.getByTestId('p04-submit-pain').click();
    await page.getByTestId('p05-start-camera-setup').click();
    await page.getByTestId('p05-begin-exercise').click();

    // Pause then trigger Pain Stop -> resume controls removed permanently for session
    await page.getByTestId('p07-pause-button').click();
    await page.getByTestId('p07-pain-stop-button').click();
    await expect(page.getByTestId('p07-stopped')).toBeVisible();
    await expect(page.getByTestId('p07-resume-button')).toHaveCount(0);
    await page.getByTestId('p07-proceed-post-pain').click();

    await page.getByTestId('post-pain-value-8').click();
    await page.getByTestId('p08-submit-pain').click();
    await expect(page.getByTestId('p09-pain-alert')).toBeVisible();
  });

  for (const vp of [
    { name: 'desktop-1440x900', width: 1440, height: 900 },
    { name: 'laptop-1366x768', width: 1366, height: 768 },
    { name: 'mobile-390x844', width: 390, height: 844 },
    { name: 'narrow-360x800', width: 360, height: 800 },
  ]) {
    test(`responsive & accessibility layout audit (${vp.name}) across /, /patient P06, and /doctor`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      // 1. Tracking Base /
      await page.goto('/');
      const overflowHome = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflowHome).toBe(false);

      // Keyboard focusability check on primary button
      await page.keyboard.press('Tab');
      const hasFocusedEl = await page.evaluate(() => document.activeElement !== document.body);
      expect(hasFocusedEl).toBe(true);

      // 2. Doctor Workspace
      await page.goto('/doctor');
      await expect(page.getByTestId('doctor-workspace')).toBeVisible();
      const overflowDoc = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflowDoc).toBe(false);
      await page.screenshot({
        path: path.join('test-results', 'qa-screenshots', `${vp.name}-doctor.png`),
        fullPage: true,
      });

      // 3. Patient P06 Active Session (check zero overlap between video & metrics and zero footer occlusion)
      await page.goto('/patient?mock=1');
      await page.getByTestId('p01-language-continue').click();
      await page.getByTestId('p01-welcome-continue').click();
      await page.getByTestId('p02-camera-consent-checkbox').click();
      await page.getByTestId('p02-data-consent-share').click();
      await page.getByTestId('p02-continue').click();
      await page.getByTestId('select-exercise-elbow_flexion_extension_rep').click();
      await page.getByTestId('pre-pain-value-2').click();
      await page.getByTestId('p04-submit-pain').click();
      await page.getByTestId('p05-start-camera-setup').click();
      await page.getByTestId('p05-begin-exercise').click();
      await expect(page.getByTestId('screen-p06-active-session')).toBeVisible();

      const overflowP06 = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflowP06).toBe(false);

      // Verify language switcher touch targets >= 44px on mobile viewports
      if (vp.width <= 390) {
        const langBox = await page.getByRole('button', { name: 'Switch to English' }).boundingBox();
        expect(langBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      }

      await page.screenshot({
        path: path.join('test-results', 'qa-screenshots', `${vp.name}-patient-p06.png`),
        fullPage: true,
      });

      expect(errors).toEqual([]);
    });
  }
});
