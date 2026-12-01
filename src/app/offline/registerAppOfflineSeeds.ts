/**
 * @fileoverview Application Composition Root: Demo Offline Seed Injection.
 *
 * Bridges feature-level demo fixtures (`features/patient/demo`, `features/rehab-tracking/config`)
 * into `shared/adapters/localOfflineStore` via Dependency Injection so `src/shared/**`
 * maintains zero dependencies on `src/features/**`.
 */

import type { PatientPlan, PatientSessionRecord } from '../../shared/contracts';
import {
  registerOfflineSeedProvider,
  type OfflineSeedConfig,
} from '../../shared/adapters';
import {
  DEMO_PATIENT_ID,
  DEMO_SESSION_HISTORY,
  createDemoPatientPlan,
} from '../../features/patient/demo/mockPatientDataPort';
import { ELBOW_FLEXION_EXTENSION_REP } from '../../features/rehab-tracking/config/exercises';

export function buildAppOfflineSeeds(): OfflineSeedConfig {
  const primaryPlan = createDemoPatientPlan({
    patientId: DEMO_PATIENT_ID,
    painStopThreshold: 7,
  });

  const secondaryPlan: PatientPlan = {
    patientId: 'demo-patient-002',
    planId: 'demo-plan-elbow-secondary',
    assignedAt: '2026-11-28T08:00:00.000Z',
    painStopThreshold: 6,
    assignedExercises: primaryPlan.assignedExercises.slice(0, 1),
  };

  const secondarySession: PatientSessionRecord = {
    id: 'demo-session-003',
    patientId: 'demo-patient-002',
    exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
    startedAt: '2026-11-29T11:00:00.000Z',
    endedAt: '2026-11-29T11:04:00.000Z',
    repsCompleted: 4,
    repGoal: 10,
    holdCompletedMs: 0,
    holdGoalMs: null,
    accuracyPercent: 72,
    painBefore: 4,
    painAfter: 7,
    derivedDataConsentGranted: true,
    derivedDataConsentAt: '2026-11-29T10:58:00.000Z',
    stopReason: 'safety_stop_pain',
    durationSeconds: 240,
  };

  return {
    patients: [
      { patientId: DEMO_PATIENT_ID, displayName: 'Ramesh Verma (Demo Patient)' },
      { patientId: 'demo-patient-002', displayName: 'Anita Nair (Demo Patient)' },
    ],
    plans: {
      [DEMO_PATIENT_ID]: primaryPlan,
      'demo-patient-002': secondaryPlan,
    },
    sessions: [...DEMO_SESSION_HISTORY, secondarySession],
  };
}

export function registerAppOfflineSeeds(): void {
  registerOfflineSeedProvider(buildAppOfflineSeeds);
}
