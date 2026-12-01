import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  DataPortError,
  HybridDoctorDataPort,
  HybridPatientDataPort,
  configureOfflineStorage,
  getOfflinePlan,
  getPendingPlanSyncIds,
  getPendingSyncSessionIds,
  isOfflineStorageVolatile,
  listOfflineSessions,
  queuePlanUpdateForCloudSync,
  queueSessionForCloudSync,
  registerOfflineSeedProvider,
  resetDemoOfflineBaseline,
  resetOfflineStoreForTests,
  resetSupabaseClientForTests,
  saveOfflinePlan,
  saveOfflineSession,
} from '../index';
import * as supabaseClientMod from '../supabaseClient';
import type { DoctorPlanUpdateDTO, PatientPlan, PatientSessionRecord } from '../../contracts';

const DEMO_PATIENT_ID = 'demo-patient-001';

function seedSharedOfflineFixtures(): void {
  const samplePlan: PatientPlan = {
    patientId: DEMO_PATIENT_ID,
    planId: 'demo-plan-elbow-v1',
    assignedAt: '2026-11-26T08:00:00.000Z',
    painStopThreshold: 7,
    assignedExercises: [
      {
        exerciseId: 'elbow_flexion_extension_rep',
        displayName: 'Elbow Flexion-Extension (Demo)',
        shortDescription: 'Bend and return.',
        instructionKey: 'elbow_flexion_extension_rep',
        demoAssetPath: '/demo-exercises/elbow-flexion-extension.svg',
        clinicianReviewStatus: 'demo_unvalidated',
        trackingDefinition: {
          id: 'elbow_flexion_extension_rep',
          name: 'Elbow Flexion-Extension (Rep Mode)',
          bodyRegion: 'upper_limb',
          side: 'left',
          mode: 'rep',
          angle: {
            proximal: 'LEFT_SHOULDER',
            vertex: 'LEFT_ELBOW',
            distal: 'LEFT_WRIST',
            startRangeDeg: [145, 180],
            targetRangeDeg: [50, 75],
            toleranceDeg: 10,
          },
          repGoal: 10,
          holdSeconds: null,
          minLandmarkVisibility: 0.65,
          targetEntryDwellMs: 200,
          maxTrackingGapMs: 1000,
          clinicianReviewStatus: 'demo_unvalidated',
        },
      },
    ],
  };

  registerOfflineSeedProvider(() => ({
    patients: [{ patientId: DEMO_PATIENT_ID, displayName: 'Test Patient One' }],
    plans: { [DEMO_PATIENT_ID]: samplePlan },
    sessions: [makeSessionRecord('seed-1'), makeSessionRecord('seed-2')],
  }));
}

function makeMemoryStorage(options?: { failSetItemOnKeys?: Set<string> }): {
  storage: Storage;
  backing: Map<string, string>;
} {
  const backing = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return backing.size;
    },
    clear: () => backing.clear(),
    getItem: (key) => backing.get(key) ?? null,
    key: (index) => Array.from(backing.keys())[index] ?? null,
    removeItem: (key) => {
      backing.delete(key);
    },
    setItem: (key, value) => {
      if (options?.failSetItemOnKeys?.has(key)) {
        const err = new DOMException('Quota exceeded', 'QuotaExceededError');
        throw err;
      }
      backing.set(key, String(value));
    },
  };
  return { storage, backing };
}

function makeSessionRecord(id: string): PatientSessionRecord {
  return {
    id,
    patientId: DEMO_PATIENT_ID,
    exerciseId: 'elbow_flexion_extension_rep',
    startedAt: '2026-12-01T08:00:00.000Z',
    endedAt: '2026-12-01T08:05:00.000Z',
    repsCompleted: 9,
    repGoal: 10,
    holdCompletedMs: 0,
    holdGoalMs: null,
    accuracyPercent: 90,
    painBefore: 2,
    painAfter: 3,
    derivedDataConsentGranted: true,
    derivedDataConsentAt: '2026-12-01T07:59:00.000Z',
    stopReason: 'completed',
    durationSeconds: 300,
  };
}

describe('Offline Store Resilience, QuotaExceededError & Supabase Error Handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetSupabaseClientForTests();
    configureOfflineStorage(undefined);
    resetOfflineStoreForTests({ resetStorageOverride: true });
    seedSharedOfflineFixtures();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    configureOfflineStorage(undefined);
    resetOfflineStoreForTests({ resetStorageOverride: true });
  });

  it('prevents stale localStorage from hiding newer memoryFallback writes on QuotaExceededError', () => {
    const failKeys = new Set<string>();
    const { storage, backing } = makeMemoryStorage({ failSetItemOnKeys: failKeys });
    configureOfflineStorage(storage);

    // Seed durable baseline into localStorage
    const initial = listOfflineSessions(DEMO_PATIENT_ID);
    expect(initial).toHaveLength(2);
    expect(isOfflineStorageVolatile()).toBe(false);

    // Trigger QuotaExceededError on subsequent session & plan writes
    failKeys.add('rehabbuddy.v1.sessions');
    failKeys.add('rehabbuddy.v1.plans');
    failKeys.add('rehabbuddy.v1.pendingSessionSync');

    const write1 = saveOfflineSession(makeSessionRecord('quota-session-1'));
    expect(write1).toEqual({ durable: false, reason: 'QUOTA_EXCEEDED' });
    expect(isOfflineStorageVolatile()).toBe(true);

    // Even though localStorage still holds only 2 sessions, read must see newest write in memoryFallback
    const afterQuota1 = listOfflineSessions(DEMO_PATIENT_ID);
    expect(afterQuota1.map((s) => s.id)).toContain('quota-session-1');
    expect(afterQuota1).toHaveLength(3);

    // Multiple sequential updates while fallback is active keep accumulating accurately
    const write2 = saveOfflineSession(makeSessionRecord('quota-session-2'));
    expect(write2).toEqual({ durable: false, reason: 'QUOTA_EXCEEDED' });
    expect(listOfflineSessions(DEMO_PATIENT_ID)).toHaveLength(4);

    // Pending sync queue is preserved under quota failure
    const qRes = queueSessionForCloudSync('quota-session-2');
    expect(qRes.durable).toBe(false);
    expect(getPendingSyncSessionIds()).toContain('quota-session-2');

    // Plan fallback update does not get shadowed by stale localStorage plan
    const basePlan = getOfflinePlan(DEMO_PATIENT_ID)!;
    const planRes = saveOfflinePlan({ ...basePlan, painStopThreshold: 4 });
    expect(planRes.durable).toBe(false);
    expect(getOfflinePlan(DEMO_PATIENT_ID)?.painStopThreshold).toBe(4);

    // Honest reload limitation: stale backing storage was untouched, so simulated reload drops volatile memory writes
    expect(JSON.parse(backing.get('rehabbuddy.v1.sessions') ?? '[]')).toHaveLength(2);
  });

  it('handles disabled localStorage, corrupted JSON, and serialization errors safely', () => {
    // 1. Disabled / null localStorage
    configureOfflineStorage(null);
    const basePlan = getOfflinePlan(DEMO_PATIENT_ID)!;
    const unavailableRes = saveOfflinePlan({ ...basePlan, painStopThreshold: 5 });
    expect(unavailableRes).toEqual({ durable: false, reason: 'STORAGE_UNAVAILABLE' });
    expect(getOfflinePlan(DEMO_PATIENT_ID)?.painStopThreshold).toBe(5);
    expect(isOfflineStorageVolatile()).toBe(true);

    // 2. Corrupted JSON recovery
    const { storage, backing } = makeMemoryStorage();
    configureOfflineStorage(storage);
    resetOfflineStoreForTests();
    backing.set('rehabbuddy.v1.sessions', '{broken_json');
    backing.set('rehabbuddy.v1.plans', 'not-valid-json');
    expect(listOfflineSessions(DEMO_PATIENT_ID)).toHaveLength(2);
    expect(getOfflinePlan(DEMO_PATIENT_ID)?.painStopThreshold).toBe(7);

    // 3. Serialization error handling (circular object)
    const circularPlan = { ...getOfflinePlan(DEMO_PATIENT_ID)! } as Record<string, unknown>;
    circularPlan.self = circularPlan;
    const serialErr = saveOfflinePlan(circularPlan as never);
    expect(serialErr).toEqual({ durable: false, reason: 'SERIALIZATION_ERROR' });
  });

  it('surfaces Supabase RLS unauthorized & validation failures instead of silently queuing or showing success', async () => {
    const fakeUpsert = vi.fn().mockResolvedValue({
      error: { code: '42501', message: 'new row violates row-level security policy', status: 403 },
    });
    const fakeClient = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: 'doc-real-1' } } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue({ upsert: fakeUpsert }),
    };
    vi.spyOn(supabaseClientMod, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    const doctorPort = new HybridDoctorDataPort();
    const plan = getOfflinePlan(DEMO_PATIENT_ID)!;
    const update: DoctorPlanUpdateDTO = {
      patientId: 'unassigned-patient-uuid',
      doctorId: 'doc-real-1',
      plan: { ...plan, patientId: 'unassigned-patient-uuid', painStopThreshold: 6 },
      updatedAt: '2026-12-01T12:00:00.000Z',
    };

    await expect(doctorPort.savePatientPlan(update)).rejects.toMatchObject({
      name: 'DataPortError',
      code: 'UNAUTHORIZED',
    });
    // Unauthorized writes must NOT be queued for background retry
    expect(doctorPort.getPendingPlanSyncIds()).toEqual([]);
  });

  it('prevents demo roster leakage when cloud clinician has zero patients or DB error', async () => {
    const emptySelectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      returns: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    const fakeClient = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: 'doc-real-1' } } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue(emptySelectChain),
    };
    vi.spyOn(supabaseClientMod, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    const doctorPort = new HybridDoctorDataPort();
    const roster = await doctorPort.listPatients('doc-real-1');
    expect(roster).toEqual([]);

    // Database failure must throw, never leak demo patients
    emptySelectChain.returns.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied', status: 403 },
    });
    await expect(doctorPort.listPatients('doc-real-1')).rejects.toThrow(DataPortError);

    // Unauthenticated call while Supabase is configured rejects instead of returning demo data
    fakeClient.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    await expect(doctorPort.listPatients('doc-real-1')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('queues transient plan sync failures, coalesces duplicates, and flushes idempotently on recovery', async () => {
    const upsertMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ error: null });

    const fakeClient = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: 'doc-real-1' } } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue({ upsert: upsertMock }),
    };
    vi.spyOn(supabaseClientMod, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    const doctorPort = new HybridDoctorDataPort();
    const plan = getOfflinePlan(DEMO_PATIENT_ID)!;

    const firstRes = await doctorPort.savePatientPlan({
      patientId: DEMO_PATIENT_ID,
      doctorId: 'doc-real-1',
      plan: { ...plan, painStopThreshold: 5 },
      updatedAt: '2026-12-01T12:00:00.000Z',
      operationId: 'op-plan-1',
    });
    expect(firstRes.outcome).toBe('saved_local_pending_sync');
    expect(getPendingPlanSyncIds()).toEqual(['op-plan-1']);

    // Queueing a newer edit for the same patient coalesces cleanly instead of replaying stale writes
    queuePlanUpdateForCloudSync(
      {
        patientId: DEMO_PATIENT_ID,
        doctorId: 'doc-real-1',
        plan: { ...plan, painStopThreshold: 4 },
        updatedAt: '2026-12-01T12:01:00.000Z',
      },
      'op-plan-2'
    );
    expect(getPendingPlanSyncIds()).toEqual(['op-plan-2']);

    const flushRes = await doctorPort.flushPendingPlanSync('doc-real-1');
    expect(flushRes).toMatchObject({ synced: 1, failedPermanent: 0, remaining: 0 });
    expect(getPendingPlanSyncIds()).toEqual([]);

    // Permanent rejection clears queue entry and avoids infinite retries
    queuePlanUpdateForCloudSync(
      {
        patientId: DEMO_PATIENT_ID,
        doctorId: 'doc-real-1',
        plan: { ...plan, painStopThreshold: 3 },
        updatedAt: '2026-12-01T12:02:00.000Z',
      },
      'op-plan-3'
    );
    upsertMock.mockResolvedValueOnce({
      error: { code: '42501', message: 'permission denied for table patient_plans', status: 403 },
    });
    const permRes = await doctorPort.flushPendingPlanSync('doc-real-1');
    expect(permRes.failedPermanent).toBe(1);
    expect(permRes.remaining).toBe(0);
  });

  it('prevents infinite retries on unauthorized patient session flush', async () => {
    const upsertMock = vi.fn().mockResolvedValue({
      error: { code: '42501', message: 'rls violation', status: 403 },
    });
    const fakeClient = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: DEMO_PATIENT_ID } } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue({ upsert: upsertMock }),
    };
    vi.spyOn(supabaseClientMod, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    const patientPort = new HybridPatientDataPort();
    await expect(patientPort.saveSession(makeSessionRecord('sess-unauth-1'))).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(getPendingSyncSessionIds()).toEqual([]);
  });

  it('persists pending plan sync across simulated reload, increments retries on transient errors, and flushes cleanly after recovery', async () => {
    const { storage, backing } = makeMemoryStorage();
    configureOfflineStorage(storage);

    const upsertMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ error: { code: '503', message: 'timeout', status: 503 } })
      .mockResolvedValueOnce({ error: null });

    const fakeClient = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: 'doc-real-1' } } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue({ upsert: upsertMock }),
    };
    vi.spyOn(supabaseClientMod, 'getSupabaseClient').mockReturnValue(fakeClient as never);

    const portBeforeReload = new HybridDoctorDataPort();
    const basePlan = getOfflinePlan(DEMO_PATIENT_ID)!;

    // Initial save hits network failure -> queued durably in backing storage
    const savedOffline = await portBeforeReload.savePatientPlan({
      patientId: DEMO_PATIENT_ID,
      doctorId: 'doc-real-1',
      plan: { ...basePlan, painStopThreshold: 4 },
      updatedAt: '2026-12-01T14:00:00.000Z',
      operationId: 'reload-op-1',
    });
    expect(savedOffline).toMatchObject({ outcome: 'saved_local_pending_sync', durableStorage: true });
    expect(backing.has('rehabbuddy.v1.pendingPlanSync')).toBe(true);

    // Simulate reload by constructing a fresh port instance backed by persisted storage
    const portAfterReload = new HybridDoctorDataPort();
    expect(portAfterReload.getPendingPlanSyncIds()).toEqual(['reload-op-1']);

    // First flush after reload encounters transient 503 -> increments attempts, keeps queue item
    const retryRes = await portAfterReload.flushPendingPlanSync('doc-real-1');
    expect(retryRes).toMatchObject({ synced: 0, failedPermanent: 0, remaining: 1 });
    const persistedQueue = JSON.parse(backing.get('rehabbuddy.v1.pendingPlanSync') ?? '[]');
    expect(persistedQueue[0]?.attempts).toBe(1);

    // Second flush succeeds -> clears queue idempotently
    const recoveredRes = await portAfterReload.flushPendingPlanSync('doc-real-1');
    expect(recoveredRes).toMatchObject({ synced: 1, failedPermanent: 0, remaining: 0 });
    expect(portAfterReload.getPendingPlanSyncIds()).toEqual([]);
  });

  it('safely restores deterministic demo baseline without removing Supabase auth tokens or unrelated keys', () => {
    const { storage, backing } = makeMemoryStorage();
    configureOfflineStorage(storage);

    backing.set('sb-project-auth-token', '{"access_token":"keep-me"}');
    const basePlan = getOfflinePlan(DEMO_PATIENT_ID)!;
    saveOfflinePlan({ ...basePlan, painStopThreshold: 4 });
    saveOfflineSession(makeSessionRecord('extra-demo-session'));
    expect(listOfflineSessions(DEMO_PATIENT_ID)).toHaveLength(3);
    expect(getOfflinePlan(DEMO_PATIENT_ID)?.painStopThreshold).toBe(4);

    const resetResult = resetDemoOfflineBaseline();
    expect(resetResult.durable).toBe(true);
    expect(listOfflineSessions(DEMO_PATIENT_ID)).toHaveLength(2);
    expect(getOfflinePlan(DEMO_PATIENT_ID)?.painStopThreshold).toBe(7);
    expect(backing.get('sb-project-auth-token')).toBe('{"access_token":"keep-me"}');
  });
});
