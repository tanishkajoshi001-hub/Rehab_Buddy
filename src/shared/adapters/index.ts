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
  backendClient,
  getApiBaseUrl,
  isBackendConfigured,
  getStoredAccessToken,
  setStoredAccessToken,
  BackendApiError,
  type TrackingFrameLandmark,
  type TrackingFrameApiResponse,
} from './backendClient';

export {
  isFirebaseClientConfigured,
  signUpWithBackend,
  signInWithBackend,
  signInDemoWithBackend,
  signInPatientWithCode,
  signOutBackend,
} from './firebaseAuth';

export {
  DataPortError,
  BackendPatientDataPort,
  BackendDoctorDataPort,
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
  addOfflinePatient,
  deleteOfflinePatient,
  getStoredAuthSession,
  clearStoredAuthSession,
  setDemoAuthSession,
  registerLocalUser,
  loginLocalUser,
  resetDemoOfflineBaseline,
  resetOfflineStoreForTests,
  type OfflineSeedConfig,
  type PendingPlanSyncEntry,
  type StorageWriteResult,
  type StoredPatientProfile,
  type StoredLocalUser,
} from './localOfflineStore';
