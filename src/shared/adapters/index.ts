/**
 * @fileoverview Shared Adapter Seams & Data Port Implementations (Person 2 Final Integration).
 */

export type {
  PatientDataPort,
  DoctorDataPort,
  DoctorPlanSaveResult,
  DoctorPlanSaveOutcome,
  DataPortErrorCode,
  PendingSyncFlushResult,
} from '../contracts';

export {
  getSupabaseClient,
  isSupabaseConfigured,
  resetSupabaseClientForTests,
} from './supabaseClient';

export {
  DataPortError,
  classifySupabaseError,
  HybridPatientDataPort,
  HybridDoctorDataPort,
  DemoDoctorDataPort,
  createPatientDataPort,
  createDoctorDataPort,
  createDemoDoctorDataPort,
} from './rehabDataPorts';

export {
  registerOfflineSeedProvider,
  configureOfflineStorage,
  isOfflineStorageVolatile,
  isKeyVolatile,
  getOfflinePlan,
  saveOfflinePlan,
  listOfflineSessions,
  saveOfflineSession,
  queueSessionForCloudSync,
  getPendingSyncSessionIds,
  clearPendingSyncSessionId,
  queuePlanUpdateForCloudSync,
  getPendingPlanSyncEntries,
  getPendingPlanSyncIds,
  clearPendingPlanSyncByOperationId,
  clearPendingPlanSyncForPatient,
  listOfflineDoctorPatientSummaries,
  resetDemoOfflineBaseline,
  resetOfflineStoreForTests,
  type OfflineSeedConfig,
  type PendingPlanSyncEntry,
  type StorageWriteResult,
  type StoredPatientProfile,
} from './localOfflineStore';
