import { test, expect } from '@playwright/test';

test.describe('Doctor Workspace & Cross-Module Sync (/doctor -> /patient)', () => {
  test('displays patient pain alerts and syncs edited plan/threshold to Patient Experience', async ({
    page,
  }) => {
    await page.goto('/doctor');

    await expect(page.getByTestId('doctor-workspace')).toBeVisible();
    await expect(page.getByTestId('doctor-patient-demo-patient-001')).toBeVisible();
    await expect(page.getByTestId('doctor-patient-demo-patient-002')).toBeVisible();
    await expect(page.getByTestId('doctor-sessions-table')).toBeVisible();

    // Update pain cutoff to 5 and add Elbow Gentle Flexion exercise
    await page.getByTestId('doctor-pain-threshold-input').fill('5');
    await page.getByTestId('doctor-add-elbow_gentle_flexion_rep').click();
    await page.getByTestId('doctor-save-plan-button').click();

    await expect(page.getByTestId('doctor-save-success')).toBeVisible();

    // Navigate to Patient View (with mock camera tracking) and verify updated plan appears
    await page.goto('/patient?mock=1');
    await page.getByTestId('p01-language-continue').click();
    await page.getByTestId('p01-welcome-continue').click();
    await page.getByTestId('p02-camera-consent-checkbox').click();
    await page.getByTestId('p02-data-consent-share').click();
    await page.getByTestId('p02-continue').click();

    await expect(page.getByTestId('screen-p03-plan')).toBeVisible();
    await expect(page.getByText('5/10')).toBeVisible();
    await expect(page.getByTestId('exercise-card-elbow_gentle_flexion_rep')).toBeVisible();
  });
});
