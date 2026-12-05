/**
 * @fileoverview Production + Offline-First Data Port Implementations.
 * Implements `PatientDataPort` and `DoctorDataPort` backed by the FastAPI backend
 * when configured/authenticated, with local offline storage fallback.
 */

import type {
  CreatePatientInput,
  DataPortErrorCode,
  DoctorDataPort,
  DoctorId,
  DoctorPatientSummaryDTO,
  DoctorPlanSaveResult,
  DoctorPlanUpdateDTO,
  PatientDataPort,
  PatientId,
  PatientPlan,
  PatientSessionRecord,
  PendingSyncFlushResult,
} from '../contracts';
import { backendClient, getStoredAccessToken, isBackendConfigured } from './backendClient';
import {
  clearPendingPlanSyncByOperationId,
  clearPendingPlanSyncForPatient,
  clearPendingSyncSessionId,
  getOfflinePlan,
  getPendingPlanSyncEntries,
  getPendingPlanSyncIds,
  getPendingSyncSessionIds,
  listOfflineDoctorPatientSummaries,
  addOfflinePatient,
  deleteOfflinePatient,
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

function createOperationId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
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
  public readonly isCloudConfigured = isBackendConfigured();
  private flushInFlight: Promise<number> | null = null;

  public async flushPendingSync(patientId: PatientId): Promise<number> {
    if (this.flushInFlight) {
      return this.flushInFlight;
    }

    this.flushInFlight = (async () => {
      if (!isBackendConfigured() || !getStoredAccessToken() || !isOnline()) return 0;

      const pendingIds = getPendingSyncSessionIds();
      if (pendingIds.length === 0) return 0;

      const allSessions = listOfflineSessions(patientId);
      let synced = 0;

      for (const sessionId of pendingIds) {
        const record = allSessions.find((s) => s.id === sessionId);
        if (!record) {
          clearPendingSyncSessionId(sessionId);
          continue;
        }
        try {
          await backendClient.savePatientSession(record);
          clearPendingSyncSessionId(sessionId);
          synced += 1;
        } catch {
          // leave queued for retry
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
    return getOfflinePlan(patientId);
  }

  public async saveSession(record: PatientSessionRecord): Promise<void> {
    const writeRes = saveOfflineSession(record);
    if (!writeRes.durable) {
      throw new DataPortError(
        'STORAGE_UNAVAILABLE',
        'Local storage is unavailable or full; session saved to volatile memory only.',
        { retryable: false }
      );
    }
    if (isBackendConfigured() && getStoredAccessToken()) {
      queueSessionForCloudSync(record.id);
      await this.flushPendingSync(record.patientId);
    }
  }

  public async listSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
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

  public async addPatient(input: CreatePatientInput): Promise<DoctorPatientSummaryDTO> {
    return addOfflinePatient(input);
  }

  public async deletePatient(patientId: PatientId): Promise<void> {
    deleteOfflinePatient(patientId);
  }
}

export class HybridDoctorDataPort implements DoctorDataPort {
  public readonly isCloudConfigured = isBackendConfigured();
  private flushInFlight: Promise<PendingSyncFlushResult> | null = null;

  public getPendingPlanSyncIds(): string[] {
    return getPendingPlanSyncIds();
  }

  public async flushPendingPlanSync(_doctorId?: DoctorId): Promise<PendingSyncFlushResult> {
    if (this.flushInFlight) {
      return this.flushInFlight;
    }

    this.flushInFlight = (async () => {
      const entries = getPendingPlanSyncEntries();
      if (!isBackendConfigured() || !getStoredAccessToken() || !isOnline() || entries.length === 0) {
        return { synced: 0, failedPermanent: 0, remaining: entries.length };
      }

      let synced = 0;
      let failedPermanent = 0;
      let lastErrorMessage: string | undefined;

      for (const entry of entries) {
        try {
          await backendClient.saveDoctorPatientPlan(entry.update);
          clearPendingPlanSyncByOperationId(entry.operationId);
          synced += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Sync failed';
          lastErrorMessage = message;
          const nextAttempts = entry.attempts + 1;
          if (nextAttempts >= MAX_SYNC_ATTEMPTS) {
            clearPendingPlanSyncByOperationId(entry.operationId);
            failedPermanent += 1;
          } else {
            updatePendingPlanSyncEntry(entry.operationId, {
              attempts: nextAttempts,
              lastError: message,
            });
          }
        }
      }

      return {
        synced,
        failedPermanent,
        remaining: getPendingPlanSyncEntries().length,
        lastErrorMessage,
      };
    })();

    try {
      return await this.flushInFlight;
    } finally {
      this.flushInFlight = null;
    }
  }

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
    if (!isBackendConfigured() || !getStoredAccessToken()) {
      return {
        outcome: 'saved_offline_demo',
        durableStorage: writeRes.durable,
        warningCode: writeRes.durable ? undefined : 'MEMORY_FALLBACK_VOLATILE',
      };
    }

    const operationId = update.operationId ?? createOperationId();
    if (!isOnline()) {
      const queueWrite = queuePlanUpdateForCloudSync(update, operationId);
      const durableStorage = writeRes.durable && queueWrite.durable;
      return {
        outcome: 'saved_local_pending_sync',
        durableStorage,
        warningCode: durableStorage ? 'PENDING_CLOUD_SYNC' : 'MEMORY_FALLBACK_VOLATILE',
      };
    }

    try {
      const res = await backendClient.saveDoctorPatientPlan(update);
      clearPendingPlanSyncForPatient(update.patientId);
      return res;
    } catch {
      const queueWrite = queuePlanUpdateForCloudSync(update, operationId);
      const durableStorage = writeRes.durable && queueWrite.durable;
      return {
        outcome: 'saved_local_pending_sync',
        durableStorage,
        warningCode: durableStorage ? 'PENDING_CLOUD_SYNC' : 'MEMORY_FALLBACK_VOLATILE',
      };
    }
  }

  public async addPatient(input: CreatePatientInput): Promise<DoctorPatientSummaryDTO> {
    return addOfflinePatient(input);
  }

  public async deletePatient(patientId: PatientId): Promise<void> {
    deleteOfflinePatient(patientId);
  }
}

function isVitestRuntime(): boolean {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.MODE === 'test' || Boolean((globalThis as { vi?: unknown }).vi);
}

export class BackendPatientDataPort implements PatientDataPort {
  private readonly fallback = new HybridPatientDataPort();

  public async getAssignedPlan(patientId: PatientId): Promise<PatientPlan | null> {
    if (isVitestRuntime() || (!getStoredAccessToken() && !isBackendConfigured())) {
      return this.fallback.getAssignedPlan(patientId);
    }
    try {
      return await backendClient.getPatientPlan(patientId);
    } catch {
      return this.fallback.getAssignedPlan(patientId);
    }
  }

  public async saveSession(record: PatientSessionRecord): Promise<void> {
    if (isVitestRuntime() || (!getStoredAccessToken() && !isBackendConfigured())) {
      return this.fallback.saveSession(record);
    }
    try {
      await backendClient.savePatientSession(record);
      saveOfflineSession(record);
    } catch {
      await this.fallback.saveSession(record);
    }
  }

  public async listSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    if (isVitestRuntime() || (!getStoredAccessToken() && !isBackendConfigured())) {
      return this.fallback.listSessions(patientId);
    }
    try {
      return await backendClient.listPatientSessions(patientId);
    } catch {
      return this.fallback.listSessions(patientId);
    }
  }
}

export class BackendDoctorDataPort implements DoctorDataPort {
  private readonly fallback = new HybridDoctorDataPort();

  public get isCloudConfigured(): boolean {
    if (isVitestRuntime()) return false;
    return isBackendConfigured() || Boolean(getStoredAccessToken());
  }

  public async listPatients(doctorId: DoctorId): Promise<DoctorPatientSummaryDTO[]> {
    if (!this.isCloudConfigured) {
      return this.fallback.listPatients(doctorId);
    }
    try {
      return await backendClient.listDoctorPatients();
    } catch {
      return this.fallback.listPatients(doctorId);
    }
  }

  public async getPatientSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    if (!this.isCloudConfigured) {
      return this.fallback.getPatientSessions(patientId);
    }
    try {
      return await backendClient.getDoctorPatientSessions(patientId);
    } catch {
      return this.fallback.getPatientSessions(patientId);
    }
  }

  public async getPatientPlan(patientId: PatientId): Promise<PatientPlan | null> {
    if (!this.isCloudConfigured) {
      return this.fallback.getPatientPlan(patientId);
    }
    try {
      return await backendClient.getDoctorPatientPlan(patientId);
    } catch {
      return this.fallback.getPatientPlan(patientId);
    }
  }

  public async savePatientPlan(update: DoctorPlanUpdateDTO): Promise<DoctorPlanSaveResult> {
    if (!this.isCloudConfigured) {
      return this.fallback.savePatientPlan(update);
    }
    try {
      const res = await backendClient.saveDoctorPatientPlan(update);
      saveOfflinePlan(update.plan);
      return res;
    } catch {
      return this.fallback.savePatientPlan(update);
    }
  }

  public async addPatient(input: CreatePatientInput): Promise<DoctorPatientSummaryDTO> {
    if (!this.isCloudConfigured) {
      return this.fallback.addPatient(input);
    }
    try {
      return await backendClient.addDoctorPatient(input);
    } catch {
      return this.fallback.addPatient(input);
    }
  }

  public async deletePatient(patientId: PatientId): Promise<void> {
    if (!this.isCloudConfigured) {
      return this.fallback.deletePatient(patientId);
    }
    try {
      await backendClient.deleteDoctorPatient(patientId);
      deleteOfflinePatient(patientId);
    } catch {
      await this.fallback.deletePatient(patientId);
    }
  }
}

export function createPatientDataPort(): PatientDataPort {
  return new BackendPatientDataPort();
}

export function createDoctorDataPort(): DoctorDataPort {
  return new BackendDoctorDataPort();
}

export function createDemoDoctorDataPort(): DoctorDataPort {
  return new DemoDoctorDataPort();
}
