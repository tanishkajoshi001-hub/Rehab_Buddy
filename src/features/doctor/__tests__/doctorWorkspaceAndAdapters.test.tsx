import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AppProviders } from '../../../app/providers/AppProviders';
import { DoctorWorkspacePage } from '../DoctorWorkspacePage';
import {
  DataPortError,
  createDoctorDataPort,
  createPatientDataPort,
  resetOfflineStoreForTests,
} from '../../../shared/adapters';
import type { DoctorDataPort } from '../../../shared/contracts';
import { registerAppOfflineSeeds } from '../../../app/offline/registerAppOfflineSeeds';
import { DEMO_PATIENT_ID } from '../../patient/demo/mockPatientDataPort';

describe('Offline/Hybrid Data Ports & Doctor Workspace (PRD F9 / FR8 / FR9)', () => {
  const originalLocalStorage = window.localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key) => store.get(key) ?? null,
      key: (index) => Array.from(store.keys())[index] ?? null,
      removeItem: (key) => {
        store.delete(key);
      },
      setItem: (key, value) => {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
    resetOfflineStoreForTests();
    registerAppOfflineSeeds();
  });

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('enforces derived-data consent in HybridPatientDataPort and persists sessions offline', async () => {
    const patientPort = createPatientDataPort();

    await expect(
      patientPort.saveSession({
        id: 'unconsented-1',
        patientId: DEMO_PATIENT_ID,
        exerciseId: 'elbow_flexion_extension_rep',
        startedAt: '2026-12-01T10:00:00.000Z',
        endedAt: '2026-12-01T10:02:00.000Z',
        repsCompleted: 5,
        repGoal: 10,
        holdCompletedMs: 0,
        holdGoalMs: null,
        accuracyPercent: null,
        painBefore: 2,
        painAfter: 2,
        derivedDataConsentGranted: false,
        derivedDataConsentAt: null,
        stopReason: 'user_stopped',
        durationSeconds: 120,
      })
    ).rejects.toThrow('DERIVED_DATA_CONSENT_REQUIRED');

    await patientPort.saveSession({
      id: 'consented-offline-1',
      patientId: DEMO_PATIENT_ID,
      exerciseId: 'elbow_flexion_extension_rep',
      startedAt: '2026-12-01T10:00:00.000Z',
      endedAt: '2026-12-01T10:02:00.000Z',
      repsCompleted: 8,
      repGoal: 10,
      holdCompletedMs: 0,
      holdGoalMs: null,
      accuracyPercent: 91,
      painBefore: 2,
      painAfter: 3,
      derivedDataConsentGranted: true,
      derivedDataConsentAt: '2026-12-01T09:58:00.000Z',
      stopReason: 'completed',
      durationSeconds: 120,
    });

    const records = await patientPort.listSessions(DEMO_PATIENT_ID);
    expect(records.some((r) => r.id === 'consented-offline-1')).toBe(true);
  });

  it('preserves demo_unvalidated on add, requires explicit review toggle, and syncs plan edits to patient', async () => {
    const doctorPort = createDoctorDataPort();
    const patientPort = createPatientDataPort();

    await act(async () => {
      render(
        <AppProviders>
          <DoctorWorkspacePage doctorPort={doctorPort} />
        </AppProviders>
      );
    });

    expect(screen.getByTestId('doctor-workspace')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getAllByText('Patients')[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-patient-demo-patient-001'));
    });
    expect(screen.getByTestId('doctor-patient-demo-patient-001')).toBeInTheDocument();
    expect(screen.getByTestId('doctor-patient-demo-patient-002')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-patient-demo-patient-001'));
    });

    // Update pain cutoff threshold and rep goal for primary patient
    const thresholdInput = screen.getByTestId('doctor-pain-threshold-input') as HTMLInputElement;
    fireEvent.change(thresholdInput, { target: { value: '5' } });

    const repGoalInput = screen.getByTestId(
      'doctor-rep-goal-elbow_flexion_extension_rep'
    ) as HTMLInputElement;
    fireEvent.change(repGoalInput, { target: { value: '12' } });

    // Assign 3rd elbow exercise -> must stay demo_unvalidated until explicitly toggled
    fireEvent.click(screen.getByTestId('doctor-add-elbow_gentle_flexion_rep'));
    expect(
      screen.getByTestId('doctor-exercise-row-elbow_gentle_flexion_rep')
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('doctor-review-toggle-elbow_gentle_flexion_rep')
    ).toHaveTextContent('Demo Unvalidated');

    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-save-plan-button'));
    });
    expect(screen.getByTestId('doctor-save-success')).toBeInTheDocument();

    // Confirm PatientDataPort retains demo_unvalidated when not explicitly toggled
    const savedBeforeReview = await patientPort.getAssignedPlan(DEMO_PATIENT_ID);
    const addedBeforeReview = savedBeforeReview?.assignedExercises.find(
      (e) => e.exerciseId === 'elbow_gentle_flexion_rep'
    );
    expect(addedBeforeReview?.clinicianReviewStatus).toBe('demo_unvalidated');
    expect(addedBeforeReview?.trackingDefinition.clinicianReviewStatus).toBe('demo_unvalidated');

    // Explicit clinician toggle updates to config reviewed
    fireEvent.click(screen.getByTestId('doctor-review-toggle-elbow_gentle_flexion_rep'));
    expect(
      screen.getByTestId('doctor-review-toggle-elbow_gentle_flexion_rep')
    ).toHaveTextContent('Config Reviewed (Portal)');

    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-save-plan-button'));
    });

    const updatedPlan = await patientPort.getAssignedPlan(DEMO_PATIENT_ID);
    expect(updatedPlan?.painStopThreshold).toBe(5);
    expect(updatedPlan?.assignedExercises).toHaveLength(3);
    expect(
      updatedPlan?.assignedExercises.find((e) => e.exerciseId === 'elbow_flexion_extension_rep')
        ?.trackingDefinition.repGoal
    ).toBe(12);
    expect(
      updatedPlan?.assignedExercises.find((e) => e.exerciseId === 'elbow_gentle_flexion_rep')
        ?.clinicianReviewStatus
    ).toBe('reviewed');
  });

  it('surfaces authorization errors without showing save success, and renders pending sync honestly', async () => {
    const basePort = createDoctorDataPort();
    const unauthorizedPort: DoctorDataPort = {
      listPatients: (id) => basePort.listPatients(id),
      getPatientSessions: (id) => basePort.getPatientSessions(id),
      getPatientPlan: (id) => basePort.getPatientPlan(id),
      savePatientPlan: vi
        .fn()
        .mockRejectedValueOnce(new DataPortError('UNAUTHORIZED', 'RLS denied patient_plans update'))
        .mockResolvedValueOnce({
          outcome: 'saved_local_pending_sync',
          durableStorage: true,
          warningCode: 'PENDING_CLOUD_SYNC',
        }),
    };

    await act(async () => {
      render(
        <AppProviders>
          <DoctorWorkspacePage doctorPort={unauthorizedPort} />
        </AppProviders>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByText('Patients')[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-patient-demo-patient-001'));
    });

    // 1. Unauthorized error shows danger banner, never success
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-save-plan-button'));
    });
    expect(screen.getByTestId('doctor-error-banner')).toHaveTextContent('Not authorized');
    expect(screen.queryByTestId('doctor-save-success')).not.toBeInTheDocument();

    // 2. Pending sync renders explicit pending-sync banner
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-save-plan-button'));
    });
    expect(screen.getByTestId('doctor-save-pending-sync')).toHaveTextContent('Saved Locally (Pending Sync)');
  });

  it('opens generated access code popup with copy option when adding a patient', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const basePort = createDoctorDataPort();
    const portWithCode: DoctorDataPort = {
      listPatients: (id) => basePort.listPatients(id),
      getPatientSessions: (id) => basePort.getPatientSessions(id),
      getPatientPlan: (id) => basePort.getPatientPlan(id),
      savePatientPlan: (plan) => basePort.savePatientPlan(plan),
      addPatient: vi.fn().mockResolvedValue({
        patientId: 'patient-code-test',
        displayName: 'Rohan Verma',
        accessCode: '4829',
        injuryFocus: 'Elbow Rehab',
        adherencePercent: 0,
        sessionCount: 0,
        painAlertCount: 0,
      }),
    };

    await act(async () => {
      render(
        <AppProviders>
          <DoctorWorkspacePage doctorPort={portWithCode} />
        </AppProviders>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByText('Patients')[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-patient-demo-patient-001'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('doctor-add-patient-toggle'));
    });

    fireEvent.change(screen.getByLabelText('Patient Full Name'), {
      target: { value: 'Rohan Verma' },
    });

    await act(async () => {
      fireEvent.submit(screen.getByTestId('doctor-add-patient-page'));
    });

    expect(screen.getByTestId('generated-code-modal')).toBeInTheDocument();
    expect(screen.getByTestId('generated-access-code')).toHaveTextContent('4829');

    await act(async () => {
      fireEvent.click(screen.getByTestId('copy-access-code-btn'));
    });

    expect(writeTextMock).toHaveBeenCalledWith('4829');
    expect(screen.getByTestId('copy-access-code-btn')).toHaveTextContent('Copied!');

    await act(async () => {
      fireEvent.click(screen.getByTestId('close-generated-code-modal-btn'));
    });

    expect(screen.queryByTestId('generated-code-modal')).not.toBeInTheDocument();
  });
});
