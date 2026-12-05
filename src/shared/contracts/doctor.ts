/**
 * @fileoverview Canonical Doctor & Backend Workspace Contracts.
 * @version 1.1.0
 * @owner Person 2 (feature/backend-doctor-release) — Authoritative for validation and finalization.
 */

import type { DoctorId, IsoTimestamp, PatientId } from './app';
import type { PatientPlan, PatientSessionRecord } from './patient';

/** Summary DTO for clinician patient roster views (owned by Person 2). */
export interface DoctorPatientSummaryDTO {
  patientId: PatientId;
  displayName: string;
  assignedPlanId: string | null;
  accessCode?: string | null;
  lastSessionAt: IsoTimestamp | null;
  adherencePercent: number | null;
  latestPainRating: number | null;
  painAlertCount?: number;
}

/** Provisional DTO for assigning or modifying a patient's exercise plan (owned by Person 2). */
export interface DoctorPlanUpdateDTO {
  patientId: PatientId;
  doctorId: DoctorId;
  plan: PatientPlan;
  updatedAt: IsoTimestamp;
  operationId?: string;
}

export type DoctorPlanSaveOutcome =
  | 'synced_cloud'
  | 'saved_local_pending_sync'
  | 'saved_offline_demo';

export type DataPortErrorCode =
  | 'UNAUTHORIZED'
  | 'VALIDATION_FAILED'
  | 'NETWORK_ERROR'
  | 'DATABASE_ERROR'
  | 'STORAGE_UNAVAILABLE';

export interface DoctorPlanSaveResult {
  outcome: DoctorPlanSaveOutcome;
  durableStorage: boolean;
  warningCode?: 'MEMORY_FALLBACK_VOLATILE' | 'PENDING_CLOUD_SYNC';
  accessCode?: string | null;
}

export interface PendingSyncFlushResult {
  synced: number;
  failedPermanent: number;
  remaining: number;
  lastErrorMessage?: string;
}

export interface CreatePatientInput {
  displayName: string;
  age?: number;
  email?: string;
  injuryFocus?: string;
  side?: 'left' | 'right';
  exerciseId?: string;
  repGoal?: number;
  durationDays?: number;
  exercises?: Array<{ exerciseId: string; repGoal?: number; side?: 'left' | 'right' }>;
}

/**
 * Clinician backend data port owned by Person 2.
 * Implemented using Supabase + Row-Level Security in the final 20% stage.
 */
export interface DoctorDataPort {
  readonly isCloudConfigured?: boolean;
  listPatients(doctorId: DoctorId): Promise<DoctorPatientSummaryDTO[]>;
  getPatientSessions(patientId: PatientId): Promise<PatientSessionRecord[]>;
  getPatientPlan(patientId: PatientId): Promise<PatientPlan | null>;
  savePatientPlan(update: DoctorPlanUpdateDTO): Promise<DoctorPlanSaveResult | void>;
  addPatient?(input: CreatePatientInput): Promise<DoctorPatientSummaryDTO>;
  deletePatient?(patientId: PatientId): Promise<void>;
  flushPendingPlanSync?(doctorId?: DoctorId): Promise<PendingSyncFlushResult>;
  getPendingPlanSyncIds?(): string[];
}
