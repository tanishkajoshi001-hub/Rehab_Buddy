/**
 * @fileoverview Canonical Patient Application Contracts (PRD Section 6.2).
 * @version 1.0.0
 * @owner Person 4 (feature/patient-experience) — Authoritative for validation and finalization.
 *
 * Notes:
 * - Person 4 owns PatientDataPort as a domain port interface.
 * - Person 2 implements the production Supabase adapter behind PatientDataPort.
 * - Reuses ExerciseDefinition and ClinicianReviewStatus from `./motion` without forking.
 */

import type { IsoTimestamp, PatientId, PlanId, SessionId } from './app';
import type { ClinicianReviewStatus, ExerciseDefinition, ExerciseId } from './motion';

/** Visual Analog Scale (VAS) pain rating from 0 (no pain) to 10 (worst pain). */
export type PainRating = number;

/**
 * Clinician-assigned exercise entry combining patient-facing display metadata
 * with Person 3's authoritative ExerciseDefinition.
 */
export interface PatientExerciseAssignment {
  exerciseId: ExerciseId;
  displayName: string;
  shortDescription: string;
  instructionKey: string;
  demoAssetPath: string | null;
  clinicianReviewStatus: ClinicianReviewStatus;
  trackingDefinition: ExerciseDefinition;
}

/** Doctor-assigned exercise plan consumed by the patient experience. */
export interface PatientPlan {
  patientId: PatientId;
  planId: PlanId;
  assignedAt: IsoTimestamp;
  painStopThreshold: number;
  durationDays?: number | null;
  assignedExercises: PatientExerciseAssignment[];
}

/**
 * Record of a completed or stopped rehabilitation session constructed by the
 * patient workflow from TrackingSessionResult and session workflow state.
 */
export interface PatientSessionRecord {
  id: SessionId;
  patientId: PatientId;
  exerciseId: ExerciseId;
  startedAt: IsoTimestamp;
  endedAt: IsoTimestamp;
  repsCompleted: number;
  repGoal: number | null;
  holdCompletedMs: number;
  holdGoalMs: number | null;
  accuracyPercent: number | null;
  painBefore: PainRating;
  painAfter: PainRating;
  derivedDataConsentGranted: boolean;
  derivedDataConsentAt: IsoTimestamp | null;
  stopReason: string;
  durationSeconds: number;
}

/**
 * Domain data port owned by Person 4.
 * Person 4 provides a local deterministic demo adapter; Person 2 provides the Supabase adapter.
 */
export interface PatientDataPort {
  getAssignedPlan(patientId: PatientId): Promise<PatientPlan | null>;
  saveSession(record: PatientSessionRecord): Promise<void>;
  listSessions(patientId: PatientId): Promise<PatientSessionRecord[]>;
}
