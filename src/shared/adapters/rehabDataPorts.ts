/**
 * @fileoverview Production + Offline-First Data Port Implementations.
 * Implements `PatientDataPort` and `DoctorDataPort` backed by Supabase when configured
 * and online, with explicit error classification, strict demo isolation in cloud mode,
 * and idempotent deferred synchronization.
 */

import type {
  DataPortErrorCode,
  DoctorDataPort,
  DoctorId,
  DoctorPatientSummaryDTO,
  DoctorPlanSaveResult,
  DoctorPlanUpdateDTO,
  PatientDataPort,
  PatientExerciseAssignment,
  PatientId,
  PatientPlan,
  PatientSessionRecord,
  PendingSyncFlushResult,
} from '../contracts';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  clearPendingPlanSyncByOperationId,
  clearPendingPlanSyncForPatient,
  clearPendingSyncSessionId,
  getOfflinePlan,
  getPendingPlanSyncEntries,
  getPendingPlanSyncIds,
  getPendingSyncSessionIds,
  listOfflineDoctorPatientSummaries,
  listOfflineSessions,
  queuePlanUpdateForCloudSync,
  queueSessionForCloudSync,
  saveOfflinePlan,
  saveOfflineSession,
  updatePendingPlanSyncEntry,
} from './localOfflineStore';

const MAX_SYNC_ATTEMPTS = 5;

export class DataPortError extends Error {
  public readonly code: DataPortErrorCode;
  public readonly retryable: boolean;
  public readonly status?: number;

  constructor(
    code: DataPortErrorCode,
    message: string,
    options?: { retryable?: boolean; status?: number }
  ) {
    super(message);
    this.name = 'DataPortError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.status = options?.status;
  }
}

interface SupabasePlanRow {
  id: string;
  patient_id: string;
  assigned_at: string;
  pain_stop_threshold: number;
  assigned_exercises: PatientExerciseAssignment[];
}

interface SupabaseSessionRow {
  id: string;
  patient_id: string;
  exercise_id: string;
  started_at: string;
  ended_at: string;
  reps_completed: number;
  rep_goal: number | null;
  hold_completed_ms: number;
  hold_goal_ms: number | null;
  accuracy_percent: number | null;
  pain_before: number;
  pain_after: number;
  derived_data_consent_granted: boolean;
  derived_data_consent_at: string | null;
  stop_reason: string;
  duration_seconds: number;
}

interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  status?: number;
}

export function classifySupabaseError(err: unknown): DataPortError {
  if (err instanceof DataPortError) {
    return err;
  }
  const obj = (typeof err === 'object' && err !== null ? err : {}) as SupabaseErrorLike;
  const code = String(obj.code ?? '');
  const message = String(obj.message ?? 'Unexpected database error.');
  const status = typeof obj.status === 'number' ? obj.status : undefined;
  const lowerMsg = message.toLowerCase();

  if (
    code === '42501' ||
    code === 'PGRST301' ||
    status === 401 ||
    status === 403 ||
    lowerMsg.includes('row-level security') ||
    lowerMsg.includes('permission denied') ||
    lowerMsg.includes('not authorized') ||
    lowerMsg.includes('jwt')
  ) {
    return new DataPortError('UNAUTHORIZED', message, { retryable: false, status });
  }

  if (
    code === '23514' ||
    code === '23502' ||
    code === '23503' ||
    code === '22P02' ||
    status === 400 ||
    status === 422 ||
    lowerMsg.includes('violates check constraint') ||
    lowerMsg.includes('invalid input')
  ) {
    return new DataPortError('VALIDATION_FAILED', message, { retryable: false, status });
  }

  if (
    err instanceof TypeError ||
    (status !== undefined && status >= 500) ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('fetch') ||
    lowerMsg.includes('timeout')
  ) {
    return new DataPortError('NETWORK_ERROR', message, { retryable: true, status });
  }

  return new DataPortError('DATABASE_ERROR', message, { retryable: false, status });
}

function createOperationId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function mapSupabaseSessionRow(row: SupabaseSessionRow): PatientSessionRecord {
  return {
    id: row.id,
    patientId: row.patient_id,
    exerciseId: row.exercise_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    repsCompleted: row.reps_completed,
    repGoal: row.rep_goal,
    holdCompletedMs: row.hold_completed_ms,
    holdGoalMs: row.hold_goal_ms,
    accuracyPercent: row.accuracy_percent,
    painBefore: row.pain_before,
    painAfter: row.pain_after,
    derivedDataConsentGranted: row.derived_data_consent_granted,
    derivedDataConsentAt: row.derived_data_consent_at,
    stopReason: row.stop_reason,
    durationSeconds: row.duration_seconds,
  };
}

function toSupabaseSessionPayload(record: PatientSessionRecord): SupabaseSessionRow {
  return {
    id: record.id,
    patient_id: record.patientId,
    exercise_id: record.exerciseId,
    started_at: record.startedAt,
    ended_at: record.endedAt,
    reps_completed: record.repsCompleted,
    rep_goal: record.repGoal,
    hold_completed_ms: record.holdCompletedMs,
    hold_goal_ms: record.holdGoalMs,
    accuracy_percent: record.accuracyPercent,
    pain_before: record.painBefore,
    pain_after: record.painAfter,
    derived_data_consent_granted: record.derivedDataConsentGranted,
    derived_data_consent_at: record.derivedDataConsentAt,
    stop_reason: record.stopReason,
    duration_seconds: record.durationSeconds,
  };
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function validatePlanUpdate(update: DoctorPlanUpdateDTO): void {
  const threshold = update.plan?.painStopThreshold;
  if (
    !update.patientId ||
    !update.plan ||
    typeof threshold !== 'number' ||
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > 10 ||
    !Array.isArray(update.plan.assignedExercises) ||
    update.plan.assignedExercises.length === 0
  ) {
    throw new DataPortError(
      'VALIDATION_FAILED',
      'Invalid clinician plan update: ensure 0–10 pain threshold and at least one assigned exercise.',
      { retryable: false }
    );
  }
}

export class HybridPatientDataPort implements PatientDataPort {
  public readonly isCloudConfigured = isSupabaseConfigured();
  private flushInFlight: Promise<number> | null = null;

  public async flushPendingSync(patientId: PatientId): Promise<number> {
    if (this.flushInFlight) {
      return this.flushInFlight;
    }

    this.flushInFlight = (async () => {
      const client = getSupabaseClient();
      if (!client || !isOnline()) return 0;

      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData.session) return 0;

      const pendingIds = getPendingSyncSessionIds();
      if (pendingIds.length === 0) return 0;

      const allSessions = listOfflineSessions(patientId);
      let synced = 0;

      for (const id of pendingIds) {
        const record = allSessions.find((item) => item.id === id);
        if (!record || !record.derivedDataConsentGranted) {
          clearPendingSyncSessionId(id);
          continue;
        }
        const { error } = await client
          .from('session_records')
          .upsert(toSupabaseSessionPayload(record), { onConflict: 'id' });
        if (!error) {
          clearPendingSyncSessionId(id);
          synced++;
        } else {
          const classified = classifySupabaseError(error);
          if (!classified.retryable) {
            // Stop permanently retrying rejected unauthorized/invalid rows
            clearPendingSyncSessionId(id);
          }
        }
      }
      return synced;
    })();

    try {
      return await this.flushInFlight;
    } finally {
      this.flushInFlight = null;
    }
  }

  public async getAssignedPlan(patientId: PatientId): Promise<PatientPlan | null> {
    const client = getSupabaseClient();
    if (client && isOnline()) {
      try {
        const { data: sessionData } = await client.auth.getSession();
        if (sessionData.session) {
          const { data, error } = await client
            .from('patient_plans')
            .select('id, patient_id, assigned_at, pain_stop_threshold, assigned_exercises')
            .eq('patient_id', patientId)
            .maybeSingle<SupabasePlanRow>();

          if (error) {
            const classified = classifySupabaseError(error);
            if (!classified.retryable) {
              throw classified;
            }
          } else if (data) {
            const plan: PatientPlan = {
              patientId: data.patient_id,
              planId: data.id,
              assignedAt: data.assigned_at,
              painStopThreshold: data.pain_stop_threshold,
              assignedExercises: data.assigned_exercises ?? [],
            };
            saveOfflinePlan(plan);
            return plan;
          } else {
            return null;
          }
        }
      } catch (err) {
        if (err instanceof DataPortError && !err.retryable) {
          throw err;
        }
      }
    }
    return getOfflinePlan(patientId);
  }

  public async saveSession(record: PatientSessionRecord): Promise<void> {
    if (!record.derivedDataConsentGranted) {
      throw new Error('DERIVED_DATA_CONSENT_REQUIRED');
    }

    // 1. Always save locally first (offline-first persistence)
    saveOfflineSession(record);

    // 2. Sync to Supabase when configured; queue only transient/offline failures
    const client = getSupabaseClient();
    if (!client) {
      return;
    }
    if (!isOnline()) {
      queueSessionForCloudSync(record.id);
      return;
    }

    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) {
      throw classifySupabaseError(sessionErr);
    }
    if (!sessionData.session) {
      queueSessionForCloudSync(record.id);
      return;
    }

    try {
      const { error } = await client
        .from('session_records')
        .upsert(toSupabaseSessionPayload(record), { onConflict: 'id' });
      if (error) {
        const classified = classifySupabaseError(error);
        if (!classified.retryable) {
          throw classified;
        }
        queueSessionForCloudSync(record.id);
      }
    } catch (err) {
      if (err instanceof DataPortError && !err.retryable) {
        throw err;
      }
      queueSessionForCloudSync(record.id);
    }
  }

  public async listSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    const client = getSupabaseClient();
    if (client && isOnline()) {
      try {
        const { data: sessionData } = await client.auth.getSession();
        if (sessionData.session) {
          await this.flushPendingSync(patientId);
          const { data, error } = await client
            .from('session_records')
            .select('*')
            .eq('patient_id', patientId)
            .order('started_at', { ascending: true })
            .returns<SupabaseSessionRow[]>();

          if (error) {
            const classified = classifySupabaseError(error);
            if (!classified.retryable) {
              throw classified;
            }
          } else if (data) {
            return data.map(mapSupabaseSessionRow);
          }
        }
      } catch (err) {
        if (err instanceof DataPortError && !err.retryable) {
          throw err;
        }
      }
    }
    return listOfflineSessions(patientId);
  }
}

export class DemoDoctorDataPort implements DoctorDataPort {
  public readonly isCloudConfigured = false;

  public async listPatients(_doctorId: DoctorId): Promise<DoctorPatientSummaryDTO[]> {
    return listOfflineDoctorPatientSummaries();
  }

  public async getPatientSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    return listOfflineSessions(patientId);
  }

  public async getPatientPlan(patientId: PatientId): Promise<PatientPlan | null> {
    return getOfflinePlan(patientId);
  }

  public async savePatientPlan(update: DoctorPlanUpdateDTO): Promise<DoctorPlanSaveResult> {
    validatePlanUpdate(update);
    const writeRes = saveOfflinePlan(update.plan);
    return {
      outcome: 'saved_offline_demo',
      durableStorage: writeRes.durable,
      warningCode: writeRes.durable ? undefined : 'MEMORY_FALLBACK_VOLATILE',
    };
  }
}

export class HybridDoctorDataPort implements DoctorDataPort {
  public readonly isCloudConfigured = isSupabaseConfigured();
  private planFlushInFlight: Promise<PendingSyncFlushResult> | null = null;

  public getPendingPlanSyncIds(): string[] {
    return getPendingPlanSyncIds();
  }

  public async flushPendingPlanSync(doctorId?: DoctorId): Promise<PendingSyncFlushResult> {
    if (this.planFlushInFlight) {
      return this.planFlushInFlight;
    }

    this.planFlushInFlight = (async () => {
      const client = getSupabaseClient();
      const pending = getPendingPlanSyncEntries();
      if (!client || !isOnline() || pending.length === 0) {
        return { synced: 0, failedPermanent: 0, remaining: pending.length };
      }

      const { data: sessionData, error: sessionErr } = await client.auth.getSession();
      if (sessionErr || !sessionData.session) {
        return {
          synced: 0,
          failedPermanent: 0,
          remaining: pending.length,
          lastErrorMessage: sessionErr?.message ?? 'Sign-in required to synchronize queued plan updates.',
        };
      }

      const authenticatedDoctorId = sessionData.session.user.id || doctorId;
      let synced = 0;
      let failedPermanent = 0;
      let lastErrorMessage: string | undefined;

      for (const entry of pending) {
        if (entry.attempts >= MAX_SYNC_ATTEMPTS) {
          failedPermanent++;
          lastErrorMessage = entry.lastError ?? 'Maximum plan sync retries exceeded.';
          continue;
        }

        const { error } = await client.from('patient_plans').upsert(
          {
            patient_id: entry.patientId,
            doctor_id: authenticatedDoctorId,
            pain_stop_threshold: entry.update.plan.painStopThreshold,
            assigned_exercises: entry.update.plan.assignedExercises,
            assigned_at: entry.update.plan.assignedAt,
            updated_at: entry.update.updatedAt,
          },
          { onConflict: 'patient_id' }
        );

        if (!error) {
          clearPendingPlanSyncByOperationId(entry.operationId);
          synced++;
        } else {
          const classified = classifySupabaseError(error);
          lastErrorMessage = classified.message;
          if (!classified.retryable) {
            clearPendingPlanSyncByOperationId(entry.operationId);
            failedPermanent++;
          } else {
            updatePendingPlanSyncEntry(entry.operationId, {
              attempts: entry.attempts + 1,
              lastError: classified.message,
            });
          }
        }
      }

      return {
        synced,
        failedPermanent,
        remaining: getPendingPlanSyncIds().length,
        lastErrorMessage,
      };
    })();

    try {
      return await this.planFlushInFlight;
    } finally {
      this.planFlushInFlight = null;
    }
  }

  public async listPatients(doctorId: DoctorId): Promise<DoctorPatientSummaryDTO[]> {
    const client = getSupabaseClient();
    if (!client) {
      // Explicit Demo/Offline mode only (Supabase not configured)
      return listOfflineDoctorPatientSummaries();
    }

    if (!isOnline()) {
      throw new DataPortError(
        'NETWORK_ERROR',
        'Network offline while Supabase clinician mode is active.',
        { retryable: true }
      );
    }

    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) {
      throw classifySupabaseError(sessionErr);
    }
    if (!sessionData.session) {
      throw new DataPortError(
        'UNAUTHORIZED',
        'Clinician sign-in is required to view assigned patient records.',
        { retryable: false }
      );
    }

    const scopedDoctorId = sessionData.session.user.id || doctorId;

    const { data: profiles, error: profilesError } = await client
      .from('profiles')
      .select('id, display_name')
      .eq('assigned_doctor_id', scopedDoctorId)
      .returns<Array<{ id: string; display_name: string }>>();

    if (profilesError) {
      throw classifySupabaseError(profilesError);
    }

    if (!profiles || profiles.length === 0) {
      return [];
    }

    const patientIds = profiles.map((p) => p.id);
    const { data: plans, error: plansError } = await client
      .from('patient_plans')
      .select('id, patient_id, pain_stop_threshold')
      .in('patient_id', patientIds)
      .returns<Array<{ id: string; patient_id: string; pain_stop_threshold: number }>>();

    if (plansError) {
      throw classifySupabaseError(plansError);
    }

    const { data: sessions, error: sessionsError } = await client
      .from('session_records')
      .select('patient_id, ended_at, pain_before, pain_after, stop_reason, started_at')
      .in('patient_id', patientIds)
      .order('started_at', { ascending: false })
      .returns<
        Array<{
          patient_id: string;
          ended_at: string;
          pain_before: number;
          pain_after: number;
          stop_reason: string;
          started_at: string;
        }>
      >();

    if (sessionsError) {
      throw classifySupabaseError(sessionsError);
    }

    return profiles.map((p) => {
      const plan = plans?.find((pl) => pl.patient_id === p.id) ?? null;
      const pSessions = (sessions ?? []).filter((s) => s.patient_id === p.id);
      const latest = pSessions[0] ?? null;
      const completed = pSessions.filter((s) => s.stop_reason === 'completed').length;
      const threshold = plan?.pain_stop_threshold ?? 7;
      const painAlertCount = pSessions.filter(
        (s) =>
          s.pain_before >= threshold ||
          s.pain_after >= threshold ||
          s.stop_reason === 'safety_stop_pain'
      ).length;

      return {
        patientId: p.id,
        displayName: p.display_name,
        assignedPlanId: plan?.id ?? null,
        lastSessionAt: latest?.ended_at ?? null,
        adherencePercent:
          pSessions.length > 0 ? Math.round((completed / pSessions.length) * 100) : null,
        latestPainRating: latest ? latest.pain_after : null,
        painAlertCount,
      };
    });
  }

  public async getPatientSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    const client = getSupabaseClient();
    if (!client) {
      return listOfflineSessions(patientId);
    }
    if (!isOnline()) {
      throw new DataPortError(
        'NETWORK_ERROR',
        'Network offline: cannot retrieve clinician session telemetry.',
        { retryable: true }
      );
    }
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) throw classifySupabaseError(sessionErr);
    if (!sessionData.session) {
      throw new DataPortError('UNAUTHORIZED', 'Clinician sign-in is required.', { retryable: false });
    }

    const { data, error } = await client
      .from('session_records')
      .select('*')
      .eq('patient_id', patientId)
      .order('started_at', { ascending: true })
      .returns<SupabaseSessionRow[]>();

    if (error) {
      throw classifySupabaseError(error);
    }
    return (data ?? []).map(mapSupabaseSessionRow);
  }

  public async getPatientPlan(patientId: PatientId): Promise<PatientPlan | null> {
    const client = getSupabaseClient();
    if (!client) {
      return getOfflinePlan(patientId);
    }
    if (!isOnline()) {
      return getOfflinePlan(patientId);
    }
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) throw classifySupabaseError(sessionErr);
    if (!sessionData.session) {
      throw new DataPortError('UNAUTHORIZED', 'Clinician sign-in is required.', { retryable: false });
    }

    const { data, error } = await client
      .from('patient_plans')
      .select('id, patient_id, assigned_at, pain_stop_threshold, assigned_exercises')
      .eq('patient_id', patientId)
      .maybeSingle<SupabasePlanRow>();

    if (error) {
      throw classifySupabaseError(error);
    }
    if (!data) {
      return null;
    }

    const plan: PatientPlan = {
      patientId: data.patient_id,
      planId: data.id,
      assignedAt: data.assigned_at,
      painStopThreshold: data.pain_stop_threshold,
      assignedExercises: data.assigned_exercises ?? [],
    };
    saveOfflinePlan(plan);
    return plan;
  }

  public async savePatientPlan(update: DoctorPlanUpdateDTO): Promise<DoctorPlanSaveResult> {
    validatePlanUpdate(update);

    const client = getSupabaseClient();
    if (!client) {
      const writeRes = saveOfflinePlan(update.plan);
      return {
        outcome: 'saved_offline_demo',
        durableStorage: writeRes.durable,
        warningCode: writeRes.durable ? undefined : 'MEMORY_FALLBACK_VOLATILE',
      };
    }

    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) {
      throw classifySupabaseError(sessionErr);
    }
    if (!sessionData.session) {
      throw new DataPortError(
        'UNAUTHORIZED',
        'Clinician sign-in is required before modifying or saving patient plans.',
        { retryable: false }
      );
    }

    const operationId = update.operationId ?? createOperationId();

    if (!isOnline()) {
      const planWrite = saveOfflinePlan(update.plan);
      const queueWrite = queuePlanUpdateForCloudSync(update, operationId);
      const durableStorage = planWrite.durable && queueWrite.durable;
      return {
        outcome: 'saved_local_pending_sync',
        durableStorage,
        warningCode: durableStorage ? 'PENDING_CLOUD_SYNC' : 'MEMORY_FALLBACK_VOLATILE',
      };
    }

    let upsertError: unknown;
    try {
      const { error } = await client.from('patient_plans').upsert(
        {
          patient_id: update.patientId,
          doctor_id: sessionData.session.user.id || update.doctorId,
          pain_stop_threshold: update.plan.painStopThreshold,
          assigned_exercises: update.plan.assignedExercises,
          assigned_at: update.plan.assignedAt,
          updated_at: update.updatedAt,
        },
        { onConflict: 'patient_id' }
      );
      upsertError = error;
    } catch (networkOrRuntimeErr) {
      upsertError = networkOrRuntimeErr;
    }

    if (upsertError) {
      const classified = classifySupabaseError(upsertError);
      if (!classified.retryable) {
        // Never queue unauthorized (RLS) or invalid (check constraint) writes
        throw classified;
      }
      const planWrite = saveOfflinePlan(update.plan);
      const queueWrite = queuePlanUpdateForCloudSync(update, operationId);
      const durableStorage = planWrite.durable && queueWrite.durable;
      return {
        outcome: 'saved_local_pending_sync',
        durableStorage,
        warningCode: durableStorage ? 'PENDING_CLOUD_SYNC' : 'MEMORY_FALLBACK_VOLATILE',
      };
    }

    const planWrite = saveOfflinePlan(update.plan);
    clearPendingPlanSyncForPatient(update.patientId);
    return {
      outcome: 'synced_cloud',
      durableStorage: planWrite.durable,
      warningCode: planWrite.durable ? undefined : 'MEMORY_FALLBACK_VOLATILE',
    };
  }
}

export function createPatientDataPort(): PatientDataPort {
  return new HybridPatientDataPort();
}

export function createDoctorDataPort(): DoctorDataPort {
  return new HybridDoctorDataPort();
}

export function createDemoDoctorDataPort(): DoctorDataPort {
  return new DemoDoctorDataPort();
}
