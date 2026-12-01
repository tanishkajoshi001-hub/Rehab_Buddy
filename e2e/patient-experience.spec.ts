import { test, expect } from '@playwright/test';
import * as path from 'path';

test.describe('Patient Experience End-to-End Flow (/patient)', () => {
  test('completes full P01-P10 patient journey without horizontal overflow and captures viewport screenshots', async ({
    page,
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/patient?mock=1');

    // Verify no horizontal overflow on desktop or mobile
    const hasOverflowStart = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflowStart).toBe(false);

    // P01 Language & Welcome
    await expect(page.getByTestId('screen-p01-language')).toBeVisible();
    await page.screenshot({
      path: path.join('test-results', 'screenshots', testInfo.project.name, 'patient-p01-language.png'),
      fullPage: true,
    });
    await page.getByTestId('p01-language-continue').click();
    await expect(page.getByTestId('screen-p01-welcome')).toBeVisible();
    await page.getByTestId('p01-welcome-continue').click();

    // P02 Consent gating: Continue disabled until both choices completed
    await expect(page.getByTestId('p02-continue')).toBeDisabled();
    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-share').click();
    await expect(page.getByTestId('p02-continue')).toBeEnabled();
    await page.getByTestId('p02-continue').click();

    // P03 Assigned Plan
    await expect(page.getByTestId('screen-p03-plan')).toBeVisible();
    await page.getByTestId('select-exercise-elbow_flexion_extension_rep').click();

    // P04 Pre-pain below threshold (3 < 7)
    await page.getByTestId('pre-pain-value-3').click();
    await page.getByTestId('p04-submit-pain').click();

    // P05 Camera Setup -> Ready -> Begin Exercise
    await page.getByTestId('p05-start-camera-setup').click();
    await expect(page.getByTestId('p05-begin-exercise')).toBeEnabled();
    await page.getByTestId('p05-begin-exercise').click();

    // P06 Active session -> Verify sticky Stop button reachable without scrolling
    await expect(page.getByTestId('screen-p06-active-session')).toBeVisible();
    await expect(page.getByTestId('p07-stop-button')).toBeInViewport();
    await page.getByTestId('p06-demo-advance').click();
    await expect(page.getByTestId('p06-rep-counter')).toContainText('1 / 10');
    await page.screenshot({
      path: path.join('test-results', 'screenshots', testInfo.project.name, 'patient-p06-active.png'),
      fullPage: true,
    });

    // Complete goal -> P08 Post-pain -> P09 Summary -> P10 Progress
    await page.getByTestId('p06-demo-goal-complete').click();
    await page.getByTestId('p07-proceed-post-pain').click();

    await page.getByTestId('post-pain-value-2').click();
    await page.getByTestId('p08-submit-pain').click();

    await expect(page.getByTestId('p09-save-success')).toBeVisible();
    await page.getByTestId('p09-view-progress').click();
    await expect(page.getByTestId('screen-p10-progress')).toBeVisible();
    await expect(page.getByTestId('p10-total-sessions')).toHaveText('3');

    const hasOverflowEnd = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflowEnd).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test('enforces Hindi locale and blocks exercise start when pain >= threshold', async ({
    page,
  }) => {
    await page.goto('/patient?mock=1');

    await page.getByTestId('language-choice-hi').click();
    await page.getByTestId('p01-language-continue').click();
    await page.getByTestId('p01-welcome-continue').click();

    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-local').click();
    await page.getByTestId('p02-continue').click();

    await page.getByTestId('select-exercise-elbow_isometric_hold').click();
    await page.getByTestId('pre-pain-value-7').click();
    await page.getByTestId('p04-submit-pain').click();

    await expect(page.getByTestId('screen-p04-safety-blocked')).toBeVisible();
  });
});
