/**
 * @fileoverview Deterministic Demo Implementation of PatientDataPort.
 * Reference: RehabBuddy Person 4 PRD (Sections 5.3, 6.2, and 6.3).
 *
 * Notice:
 * - Uses Person 3's exported elbow ExerciseDefinition fixtures directly
 *   (elbow_flexion_extension_rep and elbow_isometric_hold) without mutation.
 * - All plans and records here are explicitly labeled DEMO DATA and marked
 *   `demo_unvalidated` (not a medical recommendation).
 */

import type {
  PatientDataPort,
  PatientExerciseAssignment,
  PatientId,
  PatientPlan,
  PatientSessionRecord,
} from '../../../shared/contracts';
import {
  ELBOW_FLEXION_EXTENSION_REP,
  ELBOW_ISOMETRIC_HOLD,
} from '../../rehab-tracking/config/exercises';

export const DEMO_PATIENT_ID = 'demo-patient-001';
export const DEMO_PLAN_ID = 'demo-plan-elbow-v1';

/**
 * Non-clinical demo test threshold configured for hackathon evaluation only (PRD 5.3).
 * Not a clinically validated medical limit.
 */
export const DEFAULT_DEMO_PAIN_STOP_THRESHOLD = 7;

export type DemoDataPortMode =
  | 'populated'
  | 'empty_plan'
  | 'load_error'
  | 'save_error';

export interface MockPatientDataPortOptions {
  patientId?: PatientId;
  painStopThreshold?: number;
  mode?: DemoDataPortMode;
  initialSessions?: PatientSessionRecord[];
}

export function createDemoAssignedExercises(): PatientExerciseAssignment[] {
  return [
    {
      exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
      displayName: 'Elbow Flexion-Extension (Demo)',
      shortDescription:
        'Slowly bend your elbow up toward the target angle and return to the resting start position.',
      instructionKey: 'elbow_flexion_extension_rep',
      demoAssetPath: '/demo-exercises/elbow-flexion-extension.svg',
      clinicianReviewStatus: ELBOW_FLEXION_EXTENSION_REP.clinicianReviewStatus,
      trackingDefinition: { ...ELBOW_FLEXION_EXTENSION_REP },
    },
    {
      exerciseId: ELBOW_ISOMETRIC_HOLD.id,
      displayName: 'Elbow Isometric Hold (Demo)',
      shortDescription:
        'Bend your elbow to the target angle and hold the arm steady for the configured hold time.',
      instructionKey: 'elbow_isometric_hold',
      demoAssetPath: '/demo-exercises/elbow-isometric-hold.svg',
      clinicianReviewStatus: ELBOW_ISOMETRIC_HOLD.clinicianReviewStatus,
      trackingDefinition: { ...ELBOW_ISOMETRIC_HOLD },
    },
  ];
}

export function createDemoPatientPlan(options?: {
  patientId?: PatientId;
  painStopThreshold?: number;
}): PatientPlan {
  return {
    patientId: options?.patientId ?? DEMO_PATIENT_ID,
    planId: DEMO_PLAN_ID,
    assignedAt: '2026-11-26T08:00:00.000Z',
    painStopThreshold: options?.painStopThreshold ?? DEFAULT_DEMO_PAIN_STOP_THRESHOLD,
    assignedExercises: createDemoAssignedExercises(),
  };
}

export const DEMO_SESSION_HISTORY: readonly PatientSessionRecord[] = [
  {
    id: 'demo-session-001',
    patientId: DEMO_PATIENT_ID,
    exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
    startedAt: '2026-11-27T09:00:00.000Z',
    endedAt: '2026-11-27T09:03:20.000Z',
    repsCompleted: 10,
    repGoal: 10,
    holdCompletedMs: 0,
    holdGoalMs: null,
    accuracyPercent: 86,
    painBefore: 2,
    painAfter: 3,
    derivedDataConsentGranted: true,
    derivedDataConsentAt: '2026-11-27T08:58:00.000Z',
    stopReason: 'completed',
    durationSeconds: 200,
  },
  {
    id: 'demo-session-002',
    patientId: DEMO_PATIENT_ID,
    exerciseId: ELBOW_ISOMETRIC_HOLD.id,
    startedAt: '2026-11-28T10:15:00.000Z',
    endedAt: '2026-11-28T10:16:30.000Z',
    repsCompleted: 0,
    repGoal: null,
    holdCompletedMs: 3000,
    holdGoalMs: 3000,
    accuracyPercent: null,
    painBefore: 3,
    painAfter: 3,
    derivedDataConsentGranted: true,
    derivedDataConsentAt: '2026-11-28T10:13:00.000Z',
    stopReason: 'completed',
    durationSeconds: 90,
  },
];

function clonePlan(plan: PatientPlan): PatientPlan {
  return {
    ...plan,
    assignedExercises: plan.assignedExercises.map((item) => ({
      ...item,
      trackingDefinition: {
        ...item.trackingDefinition,
        angle: {
          ...item.trackingDefinition.angle,
          startRangeDeg: [...item.trackingDefinition.angle.startRangeDeg] as [number, number],
          targetRangeDeg: [...item.trackingDefinition.angle.targetRangeDeg] as [number, number],
        },
      },
    })),
  };
}

function cloneRecord(record: PatientSessionRecord): PatientSessionRecord {
  return { ...record };
}

export class MockPatientDataPort implements PatientDataPort {
  private readonly patientId: PatientId;
  private readonly painStopThreshold: number;
  private mode: DemoDataPortMode;
  private sessions: PatientSessionRecord[];

  constructor(options: MockPatientDataPortOptions = {}) {
    this.patientId = options.patientId ?? DEMO_PATIENT_ID;
    this.painStopThreshold =
      options.painStopThreshold ?? DEFAULT_DEMO_PAIN_STOP_THRESHOLD;
    this.mode = options.mode ?? 'populated';
    this.sessions = (options.initialSessions ?? DEMO_SESSION_HISTORY).map(cloneRecord);
  }

  public setMode(mode: DemoDataPortMode): void {
    this.mode = mode;
  }

  public async getAssignedPlan(patientId: PatientId): Promise<PatientPlan | null> {
    if (this.mode === 'load_error') {
      throw new Error('DEMO_PLAN_LOAD_FAILED');
    }
    if (this.mode === 'empty_plan' || patientId !== this.patientId) {
      return null;
    }
    return clonePlan(
      createDemoPatientPlan({
        patientId: this.patientId,
        painStopThreshold: this.painStopThreshold,
      })
    );
  }

  public async saveSession(record: PatientSessionRecord): Promise<void> {
    if (!record.derivedDataConsentGranted) {
      throw new Error('DERIVED_DATA_CONSENT_REQUIRED');
    }
    if (this.mode === 'save_error') {
      throw new Error('DEMO_SESSION_SAVE_FAILED');
    }
    // Idempotent save by record id (PRD Section 5.2)
    if (this.sessions.some((existing) => existing.id === record.id)) {
      return;
    }
    this.sessions.push(cloneRecord(record));
  }

  public async listSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    if (this.mode === 'load_error') {
      throw new Error('DEMO_SESSIONS_LOAD_FAILED');
    }
    return this.sessions
      .filter((record) => record.patientId === patientId)
      .map(cloneRecord);
  }
}

export function createMockPatientDataPort(
  options?: MockPatientDataPortOptions
): MockPatientDataPort {
  return new MockPatientDataPort(options);
}
