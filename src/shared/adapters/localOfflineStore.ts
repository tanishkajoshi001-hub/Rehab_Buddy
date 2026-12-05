/**
 * @fileoverview Persistent Offline-First Store for Patient & Doctor Data.
 *
 * Strictly generic infrastructure under `src/shared/`:
 * - ZERO imports from `src/features/**`.
 * - Seed fixtures are injected from the app composition root via `registerOfflineSeedProvider()`.
 * - Supports an injectable `Storage` backend for deterministic QuotaExceededError & unavailability testing.
 * - Enforces fallback read precedence so newer in-memory writes are never shadowed by stale localStorage.
 */

import type {
  AuthRole,
  AuthSession,
  CreatePatientInput,
  DoctorId,
  DoctorPatientSummaryDTO,
  DoctorPlanUpdateDTO,
  PatientId,
  PatientPlan,
  PatientSessionRecord,
} from '../contracts';

const STORAGE_KEYS = {
  PLANS: 'rehabbuddy.v1.plans',
  SESSIONS: 'rehabbuddy.v1.sessions',
  PENDING_SESSION_IDS: 'rehabbuddy.v1.pendingSessionSync',
  PENDING_PLAN_UPDATES: 'rehabbuddy.v1.pendingPlanSync',
  PATIENTS: 'rehabbuddy.v1.patients',
  AUTH_USERS: 'rehabbuddy.v1.authUsers',
  AUTH_SESSION: 'rehabbuddy.v1.authSession',
} as const;

export interface StoredPatientProfile {
  patientId: PatientId;
  displayName: string;
}

export interface OfflineSeedConfig {
  patients: StoredPatientProfile[];
  plans: Record<PatientId, PatientPlan>;
  sessions: PatientSessionRecord[];
}

export interface PendingPlanSyncEntry {
  operationId: string;
  patientId: PatientId;
  doctorId: DoctorId;
  update: DoctorPlanUpdateDTO;
  queuedAt: string;
  attempts: number;
  lastError?: string;
}

export interface StorageWriteResult {
  durable: boolean;
  reason?: 'QUOTA_EXCEEDED' | 'STORAGE_UNAVAILABLE' | 'SERIALIZATION_ERROR';
}

type OfflineSeedProvider = () => OfflineSeedConfig;

let seedProvider: OfflineSeedProvider | null = null;
let injectedStorage: Storage | null | undefined = undefined;

const memoryFallback = new Map<string, string>();
const volatileFallbackKeys = new Set<string>();

/**
 * Registers demo/default fixture data from the application composition root,
 * keeping `src/shared/` decoupled from feature internals.
 */
export function registerOfflineSeedProvider(provider: OfflineSeedProvider | null): void {
  seedProvider = provider;
}

/**
 * Configures the backing Storage implementation (pass `null` to simulate unavailable localStorage,
 * or `undefined` to restore `window.localStorage`).
 */
export function configureOfflineStorage(storage: Storage | null | undefined): void {
  injectedStorage = storage;
}

function resolveStorage(): Storage | null {
  if (injectedStorage !== undefined) {
    return injectedStorage;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getSeeds(): OfflineSeedConfig {
  if (!seedProvider) {
    return { patients: [], plans: {}, sessions: [] };
  }
  return seedProvider();
}

function readJson<T>(key: string): { value: T | null; corrupted: boolean; fromVolatileFallback: boolean } {
  // Precedence rule: if a previous write overflowed to memoryFallback, always read memoryFallback first
  // so stale data in localStorage never hides newer writes.
  if (memoryFallback.has(key)) {
    const rawMem = memoryFallback.get(key) ?? null;
    if (!rawMem) {
      return { value: null, corrupted: false, fromVolatileFallback: true };
    }
    try {
      return { value: JSON.parse(rawMem) as T, corrupted: false, fromVolatileFallback: true };
    } catch {
      return { value: null, corrupted: true, fromVolatileFallback: true };
    }
  }

  const storage = resolveStorage();
  if (!storage) {
    return { value: null, corrupted: false, fromVolatileFallback: false };
  }

  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return { value: null, corrupted: false, fromVolatileFallback: false };
    }
    return { value: JSON.parse(raw) as T, corrupted: false, fromVolatileFallback: false };
  } catch {
    return { value: null, corrupted: true, fromVolatileFallback: false };
  }
}

function writeJson<T>(key: string, value: T): StorageWriteResult {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return { durable: false, reason: 'SERIALIZATION_ERROR' };
  }

  const storage = resolveStorage();
  if (!storage) {
    memoryFallback.set(key, serialized);
    volatileFallbackKeys.add(key);
    return { durable: false, reason: 'STORAGE_UNAVAILABLE' };
  }

  try {
    storage.setItem(key, serialized);
    memoryFallback.delete(key);
    volatileFallbackKeys.delete(key);
    return { durable: true };
  } catch {
    memoryFallback.set(key, serialized);
    volatileFallbackKeys.add(key);
    return { durable: false, reason: 'QUOTA_EXCEEDED' };
  }
}

export function isOfflineStorageVolatile(): boolean {
  return volatileFallbackKeys.size > 0;
}

export function isKeyVolatile(key: keyof typeof STORAGE_KEYS): boolean {
  return volatileFallbackKeys.has(STORAGE_KEYS[key]);
}

function ensureSeededPlans(): Record<string, PatientPlan> {
  const existing = readJson<Record<string, PatientPlan>>(STORAGE_KEYS.PLANS);
  if (existing.value && Object.keys(existing.value).length > 0) {
    return existing.value;
  }
  const seeds = getSeeds();
  if (Object.keys(seeds.plans).length === 0) {
    return {};
  }
  const cloned = JSON.parse(JSON.stringify(seeds.plans)) as Record<string, PatientPlan>;
  writeJson(STORAGE_KEYS.PLANS, cloned);
  return cloned;
}

function ensureSeededSessions(): PatientSessionRecord[] {
  const existing = readJson<PatientSessionRecord[]>(STORAGE_KEYS.SESSIONS);
  if (existing.value) {
    return existing.value;
  }
  const seeds = getSeeds();
  if (seeds.sessions.length === 0) {
    return [];
  }
  const cloned = JSON.parse(JSON.stringify(seeds.sessions)) as PatientSessionRecord[];
  writeJson(STORAGE_KEYS.SESSIONS, cloned);
  return cloned;
}

function ensureSeededProfiles(): StoredPatientProfile[] {
  const existing = readJson<StoredPatientProfile[]>(STORAGE_KEYS.PATIENTS);
  if (existing.value && existing.value.length > 0) {
    return existing.value;
  }
  const seeds = getSeeds();
  if (seeds.patients.length === 0) {
    return [];
  }
  const cloned = JSON.parse(JSON.stringify(seeds.patients)) as StoredPatientProfile[];
  writeJson(STORAGE_KEYS.PATIENTS, cloned);
  return cloned;
}

export function getOfflinePlan(patientId: PatientId): PatientPlan | null {
  const plans = ensureSeededPlans();
  return plans[patientId] ?? null;
}

export function saveOfflinePlan(plan: PatientPlan): StorageWriteResult {
  const plans = ensureSeededPlans();
  plans[plan.patientId] = plan;
  return writeJson(STORAGE_KEYS.PLANS, plans);
}

export function listOfflineSessions(patientId: PatientId): PatientSessionRecord[] {
  const all = ensureSeededSessions();
  return all.filter((s) => s.patientId === patientId);
}

export function saveOfflineSession(record: PatientSessionRecord): StorageWriteResult {
  if (!record.derivedDataConsentGranted) {
    throw new Error('DERIVED_DATA_CONSENT_REQUIRED');
  }
  const all = ensureSeededSessions();
  if (all.some((existing) => existing.id === record.id)) {
    return {
      durable: !volatileFallbackKeys.has(STORAGE_KEYS.SESSIONS),
      reason: volatileFallbackKeys.has(STORAGE_KEYS.SESSIONS) ? 'QUOTA_EXCEEDED' : undefined,
    };
  }
  all.push(record);
  return writeJson(STORAGE_KEYS.SESSIONS, all);
}

export function queueSessionForCloudSync(sessionId: string): StorageWriteResult {
  const pending = readJson<string[]>(STORAGE_KEYS.PENDING_SESSION_IDS).value ?? [];
  if (!pending.includes(sessionId)) {
    pending.push(sessionId);
    return writeJson(STORAGE_KEYS.PENDING_SESSION_IDS, pending);
  }
  return {
    durable: !volatileFallbackKeys.has(STORAGE_KEYS.PENDING_SESSION_IDS),
  };
}

export function getPendingSyncSessionIds(): string[] {
  return readJson<string[]>(STORAGE_KEYS.PENDING_SESSION_IDS).value ?? [];
}

export function clearPendingSyncSessionId(sessionId: string): StorageWriteResult {
  const pending = readJson<string[]>(STORAGE_KEYS.PENDING_SESSION_IDS).value ?? [];
  return writeJson(
    STORAGE_KEYS.PENDING_SESSION_IDS,
    pending.filter((id) => id !== sessionId)
  );
}

export function queuePlanUpdateForCloudSync(
  update: DoctorPlanUpdateDTO,
  operationId: string
): StorageWriteResult {
  const existing = readJson<PendingPlanSyncEntry[]>(STORAGE_KEYS.PENDING_PLAN_UPDATES).value ?? [];
  // Coalesce pending plan updates per patientId to latest snapshot with its newest operationId
  const filtered = existing.filter((entry) => entry.patientId !== update.patientId);
  filtered.push({
    operationId,
    patientId: update.patientId,
    doctorId: update.doctorId,
    update: { ...update, operationId },
    queuedAt: new Date().toISOString(),
    attempts: 0,
  });
  return writeJson(STORAGE_KEYS.PENDING_PLAN_UPDATES, filtered);
}

export function getPendingPlanSyncEntries(): PendingPlanSyncEntry[] {
  return readJson<PendingPlanSyncEntry[]>(STORAGE_KEYS.PENDING_PLAN_UPDATES).value ?? [];
}

export function getPendingPlanSyncIds(): string[] {
  return getPendingPlanSyncEntries().map((entry) => entry.operationId);
}

export function updatePendingPlanSyncEntry(
  operationId: string,
  patch: Partial<Pick<PendingPlanSyncEntry, 'attempts' | 'lastError'>>
): StorageWriteResult {
  const existing = getPendingPlanSyncEntries();
  const next = existing.map((entry) =>
    entry.operationId === operationId ? { ...entry, ...patch } : entry
  );
  return writeJson(STORAGE_KEYS.PENDING_PLAN_UPDATES, next);
}

export function clearPendingPlanSyncByOperationId(operationId: string): StorageWriteResult {
  const existing = getPendingPlanSyncEntries();
  return writeJson(
    STORAGE_KEYS.PENDING_PLAN_UPDATES,
    existing.filter((entry) => entry.operationId !== operationId)
  );
}

export function clearPendingPlanSyncForPatient(patientId: PatientId): StorageWriteResult {
  const existing = getPendingPlanSyncEntries();
  return writeJson(
    STORAGE_KEYS.PENDING_PLAN_UPDATES,
    existing.filter((entry) => entry.patientId !== patientId)
  );
}

export function listOfflineDoctorPatientSummaries(): DoctorPatientSummaryDTO[] {
  const profiles = ensureSeededProfiles();
  const plans = ensureSeededPlans();
  const sessions = ensureSeededSessions();

  return profiles.map((profile) => {
    const plan = plans[profile.patientId] ?? null;
    const patientSessions = sessions
      .filter((s) => s.patientId === profile.patientId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

    const latest = patientSessions[0] ?? null;
    const completedCount = patientSessions.filter((s) => s.stopReason === 'completed').length;
    const adherencePercent =
      patientSessions.length > 0
        ? Math.round((completedCount / patientSessions.length) * 100)
        : null;

    const threshold = plan?.painStopThreshold ?? 7;
    const painAlertCount = patientSessions.filter(
      (s) =>
        s.painBefore >= threshold ||
        s.painAfter >= threshold ||
        s.stopReason === 'safety_stop_pain'
    ).length;

    return {
      patientId: profile.patientId,
      displayName: profile.displayName,
      assignedPlanId: plan?.planId ?? null,
      lastSessionAt: latest?.endedAt ?? null,
      adherencePercent,
      latestPainRating: latest ? latest.painAfter : null,
      painAlertCount,
    };
  });
}

export function addOfflinePatient(input: CreatePatientInput): DoctorPatientSummaryDTO {
  const displayName = input.displayName.trim();
  if (!displayName) {
    throw new Error('Patient display name is required.');
  }

  const profiles = ensureSeededProfiles();
  const plans = ensureSeededPlans();

  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const patientId = `patient-${slug || 'user'}-${Date.now().toString(36)}`;
  const nowIso = new Date().toISOString();
  const planId = `plan-${patientId}`;

  const nextProfiles: StoredPatientProfile[] = [...profiles, { patientId, displayName }];
  writeJson(STORAGE_KEYS.PATIENTS, nextProfiles);

  const seedPlanTemplate = Object.values(getSeeds().plans)[0];
  const requestedExercises = input.exercises && input.exercises.length > 0
    ? input.exercises
    : input.exerciseId
      ? [{ exerciseId: input.exerciseId, repGoal: input.repGoal ?? 10 }]
      : null;

  const templateExercises = seedPlanTemplate?.assignedExercises ?? [];
  const assignedExercises = requestedExercises
    ? requestedExercises.map((req) => {
        const matched = templateExercises.find((t) => t.exerciseId === req.exerciseId) ?? templateExercises[0];
        if (matched) {
          return {
            ...matched,
            exerciseId: req.exerciseId,
            trackingDefinition: {
              ...matched.trackingDefinition,
              id: req.exerciseId,
              repGoal: req.repGoal ?? matched.trackingDefinition.repGoal ?? 10,
            },
          };
        }
        return null;
      }).filter((x): x is NonNullable<typeof x> => x !== null)
    : templateExercises.map((ex) => ({ ...ex }));

  const defaultPlan: PatientPlan = {
    planId,
    patientId,
    assignedAt: nowIso,
    painStopThreshold: seedPlanTemplate?.painStopThreshold ?? 7,
    assignedExercises,
  };

  plans[patientId] = defaultPlan;
  writeJson(STORAGE_KEYS.PLANS, plans);

  const accessCode = String(1000 + Math.floor(Math.random() * 9000));

  return {
    patientId,
    displayName,
    assignedPlanId: planId,
    accessCode,
    lastSessionAt: null,
    adherencePercent: null,
    latestPainRating: null,
    painAlertCount: 0,
  };
}

export function deleteOfflinePatient(patientId: string): void {
  const profiles = ensureSeededProfiles().filter((p) => p.patientId !== patientId);
  writeJson(STORAGE_KEYS.PATIENTS, profiles);
  const plans = ensureSeededPlans();
  delete plans[patientId];
  writeJson(STORAGE_KEYS.PLANS, plans);
}

export interface StoredLocalUser {
  userId: string;
  displayName: string;
  email: string;
  password: string;
  role: AuthRole;
  createdAt: string;
}

export function getStoredAuthSession(): AuthSession | null {
  const read = readJson<AuthSession>(STORAGE_KEYS.AUTH_SESSION);
  return read.value ?? null;
}

export function setStoredAuthSession(session: AuthSession): void {
  writeJson(STORAGE_KEYS.AUTH_SESSION, session);
}

export function clearStoredAuthSession(): void {
  memoryFallback.delete(STORAGE_KEYS.AUTH_SESSION);
  volatileFallbackKeys.delete(STORAGE_KEYS.AUTH_SESSION);
  try {
    resolveStorage()?.removeItem(STORAGE_KEYS.AUTH_SESSION);
  } catch {
    // Ignore storage removal error
  }
}

export function setDemoAuthSession(role: AuthRole, displayName?: string): AuthSession {
  const session: AuthSession = {
    userId: role === 'doctor' ? 'demo-doctor-001' : 'demo-patient-001',
    displayName: displayName?.trim() || (role === 'doctor' ? 'Dr. Demo Clinician' : 'Demo Patient'),
    email: role === 'doctor' ? 'doctor@rehabbuddy.local' : 'patient@rehabbuddy.local',
    role,
    signedInAt: new Date().toISOString(),
    isDemo: true,
  };
  writeJson(STORAGE_KEYS.AUTH_SESSION, session);
  return session;
}

export function registerLocalUser(input: {
  displayName: string;
  email: string;
  password: string;
  role: AuthRole;
}): AuthSession {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (!displayName) throw new Error('Full name is required.');
  if (!email || !email.includes('@')) throw new Error('Valid email is required.');
  if (input.password.length < 4) throw new Error('Password must be at least 4 characters.');

  const existing = readJson<StoredLocalUser[]>(STORAGE_KEYS.AUTH_USERS).value ?? [];
  if (existing.some((u) => u.email === email && u.role === input.role)) {
    throw new Error(`An account for ${email} (${input.role}) already exists. Please sign in.`);
  }

  const userId = `${input.role}-${Date.now().toString(36)}`;
  const nextUser: StoredLocalUser = {
    userId,
    displayName,
    email,
    password: input.password,
    role: input.role,
    createdAt: new Date().toISOString(),
  };

  writeJson(STORAGE_KEYS.AUTH_USERS, [...existing, nextUser]);

  // If registering as a patient, ensure they also appear in the local offline roster
  if (input.role === 'patient') {
    const profiles = ensureSeededProfiles();
    if (!profiles.some((p) => p.displayName.toLowerCase() === displayName.toLowerCase())) {
      addOfflinePatient({ displayName, email });
    }
  }

  const session: AuthSession = {
    userId,
    displayName,
    email,
    role: input.role,
    signedInAt: new Date().toISOString(),
    isDemo: false,
  };
  writeJson(STORAGE_KEYS.AUTH_SESSION, session);
  return session;
}

export function loginLocalUser(input: {
  email: string;
  password: string;
  role: AuthRole;
}): AuthSession {
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error('Email is required.');
  if (!input.password) throw new Error('Password is required.');

  const users = readJson<StoredLocalUser[]>(STORAGE_KEYS.AUTH_USERS).value ?? [];
  const matched = users.find((u) => u.email === email && u.role === input.role);
  if (!matched) {
    throw new Error(`No ${input.role} account found for ${email}. Please create an account first.`);
  }
  if (matched.password !== input.password) {
    throw new Error('Incorrect password.');
  }

  const session: AuthSession = {
    userId: matched.userId,
    displayName: matched.displayName,
    email: matched.email,
    role: matched.role,
    signedInAt: new Date().toISOString(),
    isDemo: false,
  };
  writeJson(STORAGE_KEYS.AUTH_SESSION, session);
  return session;
}

export function resetDemoOfflineBaseline(): StorageWriteResult {
  const storage = resolveStorage();
  const demoKeys = [STORAGE_KEYS.PLANS, STORAGE_KEYS.SESSIONS, STORAGE_KEYS.PATIENTS] as const;

  // Safely clear only deterministic demo keys (never wipe auth, pending cloud queues, or user keys)
  for (const key of demoKeys) {
    memoryFallback.delete(key);
    volatileFallbackKeys.delete(key);
    try {
      storage?.removeItem(key);
    } catch {
      // Ignore removal error and overwrite cleanly below
    }
  }

  ensureSeededProfiles();
  ensureSeededPlans();
  ensureSeededSessions();
  return {
    durable: !demoKeys.some((k) => volatileFallbackKeys.has(k)),
  };
}

export function resetOfflineStoreForTests(options?: {
  clearSeedProvider?: boolean;
  resetStorageOverride?: boolean;
}): void {
  const storage = resolveStorage();
  try {
    if (storage) {
      storage.removeItem(STORAGE_KEYS.PLANS);
      storage.removeItem(STORAGE_KEYS.SESSIONS);
      storage.removeItem(STORAGE_KEYS.PENDING_SESSION_IDS);
      storage.removeItem(STORAGE_KEYS.PENDING_PLAN_UPDATES);
      storage.removeItem(STORAGE_KEYS.PATIENTS);
    }
  } catch {
    // Ignore storage errors during reset
  }
  memoryFallback.clear();
  volatileFallbackKeys.clear();
  if (options?.clearSeedProvider) {
    seedProvider = null;
  }
  if (options?.resetStorageOverride) {
    injectedStorage = undefined;
  }
}
