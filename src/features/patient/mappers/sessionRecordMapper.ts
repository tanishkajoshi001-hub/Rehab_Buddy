/**
 * @fileoverview Pure mapper converting Person 3's TrackingSessionResult plus
 * Person 4's session workflow state into a PatientSessionRecord.
 * Reference: RehabBuddy Person 4 PRD (Section 6.3).
 *
 * Rules enforced:
 * - Preserves null accuracyPercent, repGoal, and holdGoalMs as null (never 0).
 * - Computes durationSeconds from endedAt - startedAt.
 * - Keeps result-to-record mapping out of UI components and backend adapters.
 * - Never calls PatientDataPort.saveSession unless derivedDataConsentGranted is true.
 */

import type {
  IsoTimestamp,
  PainRating,
  PatientDataPort,
  PatientExerciseAssignment,
  PatientPlan,
  PatientSessionRecord,
  SessionId,
  TrackingSessionResult,
} from '../../../shared/contracts';
import { isValidPainRating } from '../safety/painSafety';

export interface MapTrackingResultInput {
  id?: SessionId;
  plan: PatientPlan;
  assignment: PatientExerciseAssignment;
  result: TrackingSessionResult;
  painBefore: PainRating;
  painAfter: PainRating;
  derivedDataConsentGranted: boolean;
  derivedDataConsentAt: IsoTimestamp | null;
  stopReasonOverride?: string | null;
}

function generateSessionId(): SessionId {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function computeDurationSeconds(startedAt: IsoTimestamp, endedAt: IsoTimestamp): number {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    throw new Error('TrackingSessionResult timestamps must be valid ISO-8601 dates.');
  }
  if (endMs < startMs) {
    throw new Error('TrackingSessionResult endedAt cannot precede startedAt.');
  }

  return Math.round(((endMs - startMs) / 1000) * 100) / 100;
}

/**
 * Constructs a PatientSessionRecord from a completed/stopped TrackingSessionResult
 * and the patient workflow's pain and consent state.
 */
export function mapTrackingResultToSessionRecord(
  input: MapTrackingResultInput
): PatientSessionRecord {
  const {
    id,
    plan,
    assignment,
    result,
    painBefore,
    painAfter,
    derivedDataConsentGranted,
    derivedDataConsentAt,
    stopReasonOverride,
  } = input;

  if (!plan.patientId) {
    throw new Error('Assigned plan must include a valid patientId.');
  }
  if (assignment.trackingDefinition.id !== assignment.exerciseId) {
    throw new Error(
      `Assignment exerciseId "${assignment.exerciseId}" does not match trackingDefinition.id "${assignment.trackingDefinition.id}".`
    );
  }
  if (result.exerciseId !== assignment.exerciseId) {
    throw new Error(
      `TrackingSessionResult exerciseId "${result.exerciseId}" does not match selected assignment "${assignment.exerciseId}".`
    );
  }
  if (!isValidPainRating(painBefore)) {
    throw new Error(`Invalid pre-session painBefore value: ${String(painBefore)}`);
  }
  if (!isValidPainRating(painAfter)) {
    throw new Error(`Invalid post-session painAfter value: ${String(painAfter)}`);
  }

  const holdGoalMs =
    assignment.trackingDefinition.holdSeconds !== null
      ? assignment.trackingDefinition.holdSeconds * 1000
      : null;

  return {
    id: id ?? generateSessionId(),
    patientId: plan.patientId,
    exerciseId: result.exerciseId,
    startedAt: result.startedAt,
    endedAt: result.endedAt,
    repsCompleted: result.repCount,
    repGoal: assignment.trackingDefinition.repGoal ?? null,
    holdCompletedMs: result.holdCompletedMs,
    holdGoalMs,
    accuracyPercent: result.accuracyPercent,
    painBefore,
    painAfter,
    derivedDataConsentGranted,
    derivedDataConsentAt: derivedDataConsentGranted ? derivedDataConsentAt : null,
    stopReason: stopReasonOverride ?? result.stopReason,
    durationSeconds: computeDurationSeconds(result.startedAt, result.endedAt),
  };
}

/**
 * Persists a session record through PatientDataPort only when derived-data
 * consent has been explicitly granted (PRD Sections 6.3 & 9.2).
 */
export async function persistSessionIfConsented(
  dataPort: PatientDataPort,
  record: PatientSessionRecord
): Promise<'saved' | 'skipped_no_consent'> {
  if (!record.derivedDataConsentGranted) {
    return 'skipped_no_consent';
  }
  await dataPort.saveSession(record);
  return 'saved';
}
