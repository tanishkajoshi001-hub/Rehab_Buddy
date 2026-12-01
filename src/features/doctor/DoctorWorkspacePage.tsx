import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  DoctorDataPort,
  DoctorPatientSummaryDTO,
  DoctorPlanSaveOutcome,
  DoctorPlanUpdateDTO,
  PatientExerciseAssignment,
  PatientPlan,
  PatientSessionRecord,
} from '../../shared/contracts';
import { APP_ROUTES } from '../../shared/contracts';
import {
  DataPortError,
  createDoctorDataPort,
  getSupabaseClient,
  isOfflineStorageVolatile,
  isSupabaseConfigured,
  resetDemoOfflineBaseline,
} from '../../shared/adapters';
import { Alert, Button, Card, Container, Input, Loading } from '../../shared/ui';
import {
  DEMO_EXERCISES,
  validateExerciseDefinition,
} from '../rehab-tracking/config/exercises';
import { useAppShell } from '../../app/providers/useAppShell';

export interface DoctorWorkspacePageProps {
  doctorPort?: DoctorDataPort;
  doctorId?: string;
}

const DEFAULT_DEMO_DOCTOR_ID = 'demo-doctor-001';

const DEMO_ASSET_MAP: Record<string, string> = {
  elbow_flexion_extension_rep: '/demo-exercises/elbow-flexion-extension.svg',
  elbow_isometric_hold: '/demo-exercises/elbow-isometric-hold.svg',
  elbow_gentle_flexion_rep: '/demo-exercises/elbow-flexion-extension.svg',
};

interface SaveBannerState {
  outcome: DoctorPlanSaveOutcome;
  durableStorage: boolean;
  message: string;
}

function formatDateShort(iso: string | null): string {
  if (!iso) return 'No sessions yet';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function formatDataPortError(err: unknown, fallback: string): string {
  if (err instanceof DataPortError) {
    switch (err.code) {
      case 'UNAUTHORIZED':
        return `Not authorized: ${err.message}`;
      case 'VALIDATION_FAILED':
        return `Invalid data: ${err.message}`;
      case 'NETWORK_ERROR':
        return `Network unavailable: ${err.message}`;
      case 'STORAGE_UNAVAILABLE':
        return `Browser storage unavailable: ${err.message}`;
      default:
        return `Database error: ${err.message}`;
    }
  }
  return fallback;
}

export const DoctorWorkspacePage: React.FC<DoctorWorkspacePageProps> = ({
  doctorPort: externalDoctorPort,
  doctorId = DEFAULT_DEMO_DOCTOR_ID,
}) => {
  const { navigate } = useAppShell();
  const activeDoctorPort = useMemo<DoctorDataPort>(
    () => externalDoctorPort ?? createDoctorDataPort(),
    [externalDoctorPort]
  );
  const cloudConfigured = isSupabaseConfigured();

  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(() => !getSupabaseClient());
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authStatusMsg, setAuthStatusMsg] = useState<string | null>(null);

  const effectiveDoctorId = authUserId ?? doctorId;
  const requiresCloudLogin = cloudConfigured && !authUserId && !externalDoctorPort;

  const [patients, setPatients] = useState<DoctorPatientSummaryDTO[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientSessions, setPatientSessions] = useState<PatientSessionRecord[]>([]);
  const [editablePlan, setEditablePlan] = useState<PatientPlan | null>(null);

  const [loadingRoster, setLoadingRoster] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [savingPlan, setSavingPlan] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<SaveBannerState | null>(null);
  const [storageVolatileWarning, setStorageVolatileWarning] = useState<boolean>(() =>
    isOfflineStorageVolatile()
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(
    () => activeDoctorPort.getPendingPlanSyncIds?.().length ?? 0
  );
  const [syncErrorNotice, setSyncErrorNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      return;
    }
    void client.auth.getSession().then(({ data }) => {
      setAuthUserId(data.session?.user?.id ?? null);
      setAuthChecked(true);
    });
  }, []);

  const resolvedDoctorId = effectiveDoctorId || DEFAULT_DEMO_DOCTOR_ID;

  const refreshPendingQueueStatus = useCallback(async () => {
    if (activeDoctorPort.flushPendingPlanSync && authUserId) {
      const flushRes = await activeDoctorPort.flushPendingPlanSync(resolvedDoctorId);
      setPendingSyncCount(flushRes.remaining);
      if (flushRes.failedPermanent > 0 && flushRes.lastErrorMessage) {
        setSyncErrorNotice(
          `Queued plan sync rejected permanently: ${flushRes.lastErrorMessage}`
        );
      } else if (flushRes.synced > 0) {
        setSyncErrorNotice(null);
      }
    } else {
      setPendingSyncCount(activeDoctorPort.getPendingPlanSyncIds?.().length ?? 0);
    }
    setStorageVolatileWarning(isOfflineStorageVolatile());
  }, [activeDoctorPort, authUserId, resolvedDoctorId]);

  const refreshRoster = useCallback(async () => {
    if (!authChecked) return;
    if (requiresCloudLogin) {
      setPatients([]);
      setSelectedPatientId('');
      setLoadingRoster(false);
      return;
    }
    setLoadingRoster(true);
    setErrorMessage(null);
    try {
      const roster = await activeDoctorPort.listPatients(resolvedDoctorId);
      setPatients(roster);
      setSelectedPatientId((prev) =>
        prev && roster.some((p) => p.patientId === prev)
          ? prev
          : roster[0]?.patientId ?? ''
      );
    } catch (err) {
      setPatients([]);
      setErrorMessage(formatDataPortError(err, 'Unable to load assigned patients.'));
    } finally {
      setLoadingRoster(false);
    }
  }, [activeDoctorPort, authChecked, requiresCloudLogin, resolvedDoctorId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      await refreshRoster();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshRoster]);

  useEffect(() => {
    const handleOnline = () => {
      void refreshPendingQueueStatus().then(() => refreshRoster());
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [refreshPendingQueueStatus, refreshRoster]);

  useEffect(() => {
    if (!selectedPatientId || requiresCloudLogin) {
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setLoadingDetail(true);
      setErrorMessage(null);
      try {
        const [sessions, plan] = await Promise.all([
          activeDoctorPort.getPatientSessions(selectedPatientId),
          activeDoctorPort.getPatientPlan(selectedPatientId),
        ]);
        if (cancelled) return;
        setPatientSessions(sessions);
        setEditablePlan(
          plan ?? {
            patientId: selectedPatientId,
            planId: `plan-${selectedPatientId}`,
            assignedAt: new Date().toISOString(),
            painStopThreshold: 7,
            assignedExercises: [],
          }
        );
        setSaveBanner(null);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(formatDataPortError(err, 'Failed to load patient details.'));
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoctorPort, requiresCloudLogin, selectedPatientId]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) return;
    setAuthStatusMsg(null);
    const { data, error } = await client.auth.signInWithPassword({
      email: authEmail.trim(),
      password: authPassword,
    });
    if (error) {
      setAuthStatusMsg(`Sign-in error: ${error.message}`);
      return;
    }
    setAuthUserId(data.user?.id ?? null);
    setAuthStatusMsg('Signed in cleanly via Supabase Auth.');
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    setAuthUserId(null);
    setPatients([]);
    setSelectedPatientId('');
    setEditablePlan(null);
    setAuthStatusMsg('Signed out cleanly.');
  };

  const handleThresholdChange = (rawValue: string) => {
    if (!editablePlan) return;
    const parsed = Number(rawValue);
    const clamped = Number.isFinite(parsed) ? Math.min(10, Math.max(0, Math.round(parsed))) : 7;
    setEditablePlan({
      ...editablePlan,
      painStopThreshold: clamped,
    });
    setSaveBanner(null);
  };

  const handleUpdateExerciseField = (
    exerciseId: string,
    updater: (assignment: PatientExerciseAssignment) => PatientExerciseAssignment
  ) => {
    if (!editablePlan) return;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.map((ex) =>
        ex.exerciseId === exerciseId ? updater(ex) : ex
      ),
    });
    setSaveBanner(null);
  };

  const handleAddExercise = (catalogId: string) => {
    if (!editablePlan) return;
    if (editablePlan.assignedExercises.some((ex) => ex.exerciseId === catalogId)) {
      return;
    }
    const template = DEMO_EXERCISES[catalogId];
    if (!template) return;

    // Preserve template's `demo_unvalidated` status cleanly; never auto-upgrade on add.
    const newAssignment: PatientExerciseAssignment = {
      exerciseId: template.id,
      displayName: template.name,
      shortDescription: `Clinician-assigned ${template.name}`,
      instructionKey: template.id,
      demoAssetPath: DEMO_ASSET_MAP[template.id] ?? '/demo-exercises/elbow-flexion-extension.svg',
      clinicianReviewStatus: template.clinicianReviewStatus,
      trackingDefinition: {
        ...template,
        angle: {
          ...template.angle,
          startRangeDeg: [...template.angle.startRangeDeg],
          targetRangeDeg: [...template.angle.targetRangeDeg],
        },
      },
    };

    setEditablePlan({
      ...editablePlan,
      assignedExercises: [...editablePlan.assignedExercises, newAssignment],
    });
    setSaveBanner(null);
  };

  const handleRemoveExercise = (exerciseId: string) => {
    if (!editablePlan) return;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.filter(
        (ex) => ex.exerciseId !== exerciseId
      ),
    });
    setSaveBanner(null);
  };

  const handleSavePlan = async () => {
    if (!editablePlan) return;
    setErrorMessage(null);
    setSaveBanner(null);

    if (editablePlan.assignedExercises.length === 0) {
      setErrorMessage('Invalid data: Assign at least one exercise before saving the plan.');
      return;
    }

    for (const assignment of editablePlan.assignedExercises) {
      const check = validateExerciseDefinition(assignment.trackingDefinition);
      if (!check.valid) {
        setErrorMessage(
          `Invalid data for "${assignment.displayName}": ${check.errors.join(', ')}`
        );
        return;
      }
    }

    setSavingPlan(true);
    try {
      const update: DoctorPlanUpdateDTO = {
        patientId: editablePlan.patientId,
        doctorId: resolvedDoctorId,
        plan: editablePlan,
        updatedAt: new Date().toISOString(),
      };
      const result = await activeDoctorPort.savePatientPlan(update);
      const outcome: DoctorPlanSaveOutcome = result?.outcome ?? 'saved_offline_demo';
      const durableStorage = result?.durableStorage ?? !isOfflineStorageVolatile();

      setStorageVolatileWarning(!durableStorage || isOfflineStorageVolatile());
      setPendingSyncCount(activeDoctorPort.getPendingPlanSyncIds?.().length ?? 0);

      let message =
        'Saved locally in Offline / Demo mode. Demo settings are active on this device only.';
      if (outcome === 'synced_cloud') {
        message = 'Saved to cloud: Assigned plan & ROM thresholds synced to Supabase.';
      } else if (outcome === 'saved_local_pending_sync') {
        message =
          'Saved locally — pending cloud synchronization. Changes will sync automatically when connectivity returns.';
      }

      setSaveBanner({
        outcome,
        durableStorage,
        message,
      });
      await refreshRoster();
    } catch (err) {
      setSaveBanner(null);
      setErrorMessage(formatDataPortError(err, 'Save failed: Unable to persist patient plan.'));
    } finally {
      setSavingPlan(false);
    }
  };

  const handleResetDemoData = async () => {
    if (cloudConfigured || authUserId) {
      return;
    }
    setErrorMessage(null);
    const res = resetDemoOfflineBaseline();
    setStorageVolatileWarning(!res.durable || isOfflineStorageVolatile());
    await refreshRoster();
    if (selectedPatientId) {
      const [sessions, plan] = await Promise.all([
        activeDoctorPort.getPatientSessions(selectedPatientId),
        activeDoctorPort.getPatientPlan(selectedPatientId),
      ]);
      setPatientSessions(sessions);
      setEditablePlan(plan);
    }
    setSaveBanner({
      outcome: 'saved_offline_demo',
      durableStorage: res.durable,
      message: 'Demo dataset restored to deterministic initial state (auth & cloud records untouched).',
    });
  };

  const selectedPatient =
    patients.find((p) => p.patientId === selectedPatientId) ?? null;

  const painAlertSessions = patientSessions.filter(
    (s) =>
      editablePlan !== null &&
      (s.painBefore >= editablePlan.painStopThreshold ||
        s.painAfter >= editablePlan.painStopThreshold ||
        s.stopReason === 'safety_stop_pain')
  );

  const unassignedCatalogIds = Object.keys(DEMO_EXERCISES).filter(
    (id) => !editablePlan?.assignedExercises.some((ex) => ex.exerciseId === id)
  );

  return (
    <Container maxWidth="xl" className="px-0 py-2 flex flex-col gap-5" data-testid="doctor-workspace">
      {/* Header Banner */}
      <Card className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-300">
            <Stethoscope className="w-4 h-4" aria-hidden="true" />
            <span>Doctor Workspace & Plan Management • MVP F9 / FR9 (Elbow & Forearm)</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Clinician Rehabilitation Portal</h2>
          <p className="text-sm text-slate-300">
            Review patient adherence, accuracy, pain safety reports, and customize prescribed ROM thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
              cloudConfigured && authUserId
                ? 'bg-emerald-950/70 text-emerald-200 border-emerald-700/70'
                : cloudConfigured
                  ? 'bg-rose-950/70 text-rose-200 border-rose-700/70'
                  : 'bg-amber-950/70 text-amber-200 border-amber-700/70'
            }`}
            data-testid="doctor-mode-badge"
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {cloudConfigured && authUserId
                ? 'Supabase Connected'
                : cloudConfigured
                  ? 'Cloud Mode • Sign-In Required'
                  : 'Offline / Demo Clinician Mode'}
            </span>
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(APP_ROUTES.PATIENT)}
            data-testid="doctor-open-patient-view"
          >
            Open Patient View
          </Button>
          {!cloudConfigured && !authUserId && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleResetDemoData()}
              data-testid="doctor-reset-demo-button"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Supabase Auth Bar when configured */}
      {cloudConfigured && (
        <Card className="bg-slate-900/70">
          {authUserId ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-300">
                Authenticated Clinician ID: <code className="text-brand-300">{authUserId}</code>
              </span>
              <Button variant="secondary" size="sm" onClick={() => void handleSignOut()}>
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSignIn(e)} className="flex flex-wrap items-end gap-3">
              <Input
                label="Clinician Email"
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="doctor@clinic.example"
              />
              <Input
                label="Password"
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
              />
              <Button type="submit" size="md">
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Sign In</span>
              </Button>
            </form>
          )}
          {authStatusMsg && <p className="text-xs text-slate-300 mt-2">{authStatusMsg}</p>}
        </Card>
      )}

      {storageVolatileWarning && (
        <div data-testid="doctor-storage-volatile-warning">
          <Alert
            tone="warning"
            title="Volatile Memory Fallback Active"
            description="Browser localStorage quota was exceeded or unavailable. Recent edits are kept in memory only and will not survive a page reload."
          />
        </div>
      )}

      {pendingSyncCount > 0 && (
        <div data-testid="doctor-pending-sync-banner">
          <Alert
            tone="info"
            title={`Pending Cloud Sync (${pendingSyncCount})`}
            description="One or more plan edits are saved locally and queued for idempotent synchronization when connectivity resumes."
          />
          <div className="mt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refreshPendingQueueStatus()}
              data-testid="doctor-retry-sync-button"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Cloud Sync</span>
            </Button>
          </div>
        </div>
      )}

      {syncErrorNotice && (
        <Alert tone="danger" title="Synchronization Failure" description={syncErrorNotice} />
      )}

      {errorMessage && (
        <div data-testid="doctor-error-banner">
          <Alert tone="danger" title="Save / Load Failed" description={errorMessage} />
        </div>
      )}

      {saveBanner && (
        <div
          data-testid={
            saveBanner.outcome === 'saved_local_pending_sync'
              ? 'doctor-save-pending-sync'
              : 'doctor-save-success'
          }
        >
          <Alert
            tone={saveBanner.outcome === 'saved_local_pending_sync' ? 'warning' : 'success'}
            title={
              saveBanner.outcome === 'synced_cloud'
                ? 'Saved to Cloud'
                : saveBanner.outcome === 'saved_local_pending_sync'
                  ? 'Saved Locally (Pending Sync)'
                  : 'Saved to Offline Demo Store'
            }
            description={saveBanner.message}
          />
        </div>
      )}

      {requiresCloudLogin ? (
        <Card data-testid="doctor-auth-required-card">
          <Alert
            tone="info"
            title="Clinician Sign-In Required"
            description="Sign in with your Supabase clinician credentials above to view assigned patient records and edit patient plans. Demo patient rosters are hidden in cloud mode."
          />
        </Card>
      ) : loadingRoster ? (
        <Card>
          <Loading label="Loading patient roster..." />
        </Card>
      ) : patients.length === 0 ? (
        <Card data-testid="doctor-empty-roster">
          <Alert
            tone="info"
            title="No Assigned Patients"
            description="No patients are currently assigned to your clinician account."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Patient Roster */}
          <Card className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Users className="w-4 h-4 text-brand-400" aria-hidden="true" />
              <span>Assigned Patients ({patients.length})</span>
            </div>

            <div className="space-y-2.5" role="list" aria-label="Assigned patient roster">
              {patients.map((patient) => {
                const isSelected = patient.patientId === selectedPatientId;
                const hasPainAlerts = (patient.painAlertCount ?? 0) > 0;
                return (
                  <button
                    key={patient.patientId}
                    type="button"
                    role="listitem"
                    onClick={() => setSelectedPatientId(patient.patientId)}
                    data-testid={`doctor-patient-${patient.patientId}`}
                    className={`w-full text-left rounded-xl p-3.5 border transition-colors ${
                      isSelected
                        ? 'bg-brand-950/60 border-brand-500 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{patient.displayName}</span>
                      {hasPainAlerts && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-950 text-rose-200 border border-rose-700">
                          <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                          <span>{patient.painAlertCount} Alert</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        Adherence:{' '}
                        <strong className="text-slate-200">
                          {patient.adherencePercent !== null ? `${patient.adherencePercent}%` : 'N/A'}
                        </strong>
                      </span>
                      <span>
                        Latest Pain:{' '}
                        <strong className="text-slate-200">
                          {patient.latestPainRating !== null ? `${patient.latestPainRating}/10` : 'N/A'}
                        </strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Right Column: Selected Patient Analytics + Plan Assignment Editor */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {loadingDetail ? (
              <Card>
                <Loading label="Loading patient telemetry and plan..." />
              </Card>
            ) : (
              <>
                {/* Pain Safety Alerts & Progress Summary */}
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-brand-400" aria-hidden="true" />
                      <h3 className="text-lg font-bold text-white">
                        {selectedPatient?.displayName ?? 'Patient Progress & Pain Reports'}
                      </h3>
                    </div>
                    <span className="text-xs text-slate-400">
                      Last session: {formatDateShort(selectedPatient?.lastSessionAt ?? null)}
                    </span>
                  </div>

                  {painAlertSessions.length > 0 && (
                    <Alert
                      tone="danger"
                      title={`High Pain Alert (${painAlertSessions.length} session${
                        painAlertSessions.length > 1 ? 's' : ''
                      })`}
                      description={`Patient reported pain >= ${
                        editablePlan?.painStopThreshold ?? 7
                      }/10 or triggered a pain safety stop. Review before advancing targets.`}
                    />
                  )}

                  {patientSessions.length === 0 ? (
                    <Alert
                      tone="info"
                      title="No Recorded Sessions Yet"
                      description="Consented patient sessions will appear here automatically."
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                      <table
                        className="w-full text-left text-xs text-slate-200 border-collapse"
                        data-testid="doctor-sessions-table"
                      >
                        <thead className="bg-slate-950 text-slate-300 uppercase tracking-wider">
                          <tr>
                            <th className="px-3 py-2.5 border-b border-slate-800">Date</th>
                            <th className="px-3 py-2.5 border-b border-slate-800">Exercise</th>
                            <th className="px-3 py-2.5 border-b border-slate-800">Reps / Hold</th>
                            <th className="px-3 py-2.5 border-b border-slate-800">Accuracy</th>
                            <th className="px-3 py-2.5 border-b border-slate-800">Pain</th>
                            <th className="px-3 py-2.5 border-b border-slate-800">Outcome</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...patientSessions].reverse().map((rec) => (
                            <tr
                              key={rec.id}
                              className="border-b border-slate-800/70 last:border-b-0 bg-slate-900/40"
                            >
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {formatDateShort(rec.startedAt)}
                              </td>
                              <td className="px-3 py-2.5">
                                {DEMO_EXERCISES[rec.exerciseId]?.name ?? rec.exerciseId}
                              </td>
                              <td className="px-3 py-2.5 font-mono">
                                {rec.repGoal !== null
                                  ? `${rec.repsCompleted}/${rec.repGoal} reps`
                                  : `${(rec.holdCompletedMs / 1000).toFixed(1)}s`}
                              </td>
                              <td className="px-3 py-2.5 font-mono">
                                {rec.accuracyPercent !== null
                                  ? `${rec.accuracyPercent}%`
                                  : 'Not available'}
                              </td>
                              <td className="px-3 py-2.5 font-mono">
                                {rec.painBefore} → {rec.painAfter}
                              </td>
                              <td className="px-3 py-2.5">{rec.stopReason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                {/* Exercise Plan & ROM Threshold Editor */}
                {editablePlan && (
                  <Card className="space-y-5" data-testid="doctor-plan-editor">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <ClipboardCheck className="w-5 h-5 text-brand-400" aria-hidden="true" />
                        <h3 className="text-lg font-bold text-white">
                          Prescribed Plan & ROM Thresholds
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="doctor-pain-threshold"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Pain Cutoff (0–10):
                        </label>
                        <input
                          id="doctor-pain-threshold"
                          data-testid="doctor-pain-threshold-input"
                          type="number"
                          min={0}
                          max={10}
                          value={editablePlan.painStopThreshold}
                          onChange={(e) => handleThresholdChange(e.target.value)}
                          className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                        />
                      </div>
                    </div>

                    <Alert
                      tone="warning"
                      title="Clinical Parameter Disclaimer"
                      description="Default catalog ROM angles and thresholds are unvalidated engineering demo values (`demo_unvalidated`). Explicitly marking parameters as config-reviewed indicates clinician portal inspection only and is not independent clinical validation."
                    />

                    <div className="space-y-4">
                      {editablePlan.assignedExercises.map((assignment) => {
                        const def = assignment.trackingDefinition;
                        const isReviewed =
                          assignment.clinicianReviewStatus === 'reviewed' &&
                          def.clinicianReviewStatus === 'reviewed';
                        return (
                          <div
                            key={assignment.exerciseId}
                            className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-3"
                            data-testid={`doctor-exercise-row-${assignment.exerciseId}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-white text-sm">
                                  {assignment.displayName}
                                </p>
                                <p className="text-xs text-slate-400">
                                  Joint: {def.angle.proximal} → {def.angle.vertex} → {def.angle.distal} ({def.mode})
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  data-testid={`doctor-review-toggle-${assignment.exerciseId}`}
                                  onClick={() =>
                                    handleUpdateExerciseField(assignment.exerciseId, (ex) => {
                                      const nextStatus = isReviewed ? 'demo_unvalidated' : 'reviewed';
                                      return {
                                        ...ex,
                                        clinicianReviewStatus: nextStatus,
                                        trackingDefinition: {
                                          ...ex.trackingDefinition,
                                          clinicianReviewStatus: nextStatus,
                                        },
                                      };
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                    isReviewed
                                      ? 'bg-emerald-950/70 text-emerald-200 border-emerald-700/70'
                                      : 'bg-amber-950/70 text-amber-200 border-amber-700/70'
                                  }`}
                                >
                                  {isReviewed ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>
                                    {isReviewed
                                      ? 'Config Reviewed (Portal)'
                                      : 'Demo Unvalidated'}
                                  </span>
                                </button>

                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Remove ${assignment.displayName}`}
                                  onClick={() => handleRemoveExercise(assignment.exerciseId)}
                                >
                                  <Trash2 className="w-4 h-4 text-rose-400" aria-hidden="true" />
                                </Button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <label className="text-xs text-slate-300 space-y-1">
                                <span>Target Min (°)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={180}
                                  value={def.angle.targetRangeDeg[0]}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    handleUpdateExerciseField(assignment.exerciseId, (ex) => ({
                                      ...ex,
                                      trackingDefinition: {
                                        ...ex.trackingDefinition,
                                        angle: {
                                          ...ex.trackingDefinition.angle,
                                          targetRangeDeg: [v, ex.trackingDefinition.angle.targetRangeDeg[1]],
                                        },
                                      },
                                    }));
                                  }}
                                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                                />
                              </label>

                              <label className="text-xs text-slate-300 space-y-1">
                                <span>Target Max (°)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={180}
                                  value={def.angle.targetRangeDeg[1]}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    handleUpdateExerciseField(assignment.exerciseId, (ex) => ({
                                      ...ex,
                                      trackingDefinition: {
                                        ...ex.trackingDefinition,
                                        angle: {
                                          ...ex.trackingDefinition.angle,
                                          targetRangeDeg: [ex.trackingDefinition.angle.targetRangeDeg[0], v],
                                        },
                                      },
                                    }));
                                  }}
                                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                                />
                              </label>

                              <label className="text-xs text-slate-300 space-y-1">
                                <span>Tolerance (±°)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={45}
                                  value={def.angle.toleranceDeg}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    handleUpdateExerciseField(assignment.exerciseId, (ex) => ({
                                      ...ex,
                                      trackingDefinition: {
                                        ...ex.trackingDefinition,
                                        angle: {
                                          ...ex.trackingDefinition.angle,
                                          toleranceDeg: v,
                                        },
                                      },
                                    }));
                                  }}
                                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                                />
                              </label>

                              {def.mode === 'rep' ? (
                                <label className="text-xs text-slate-300 space-y-1">
                                  <span>Rep Goal</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    data-testid={`doctor-rep-goal-${assignment.exerciseId}`}
                                    value={def.repGoal ?? 10}
                                    onChange={(e) => {
                                      const v = Math.max(1, Math.round(Number(e.target.value) || 1));
                                      handleUpdateExerciseField(assignment.exerciseId, (ex) => ({
                                        ...ex,
                                        trackingDefinition: {
                                          ...ex.trackingDefinition,
                                          repGoal: v,
                                        },
                                      }));
                                    }}
                                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                                  />
                                </label>
                              ) : (
                                <label className="text-xs text-slate-300 space-y-1">
                                  <span>Hold (seconds)</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={120}
                                    data-testid={`doctor-hold-seconds-${assignment.exerciseId}`}
                                    value={def.holdSeconds ?? 3}
                                    onChange={(e) => {
                                      const v = Math.max(1, Math.round(Number(e.target.value) || 1));
                                      handleUpdateExerciseField(assignment.exerciseId, (ex) => ({
                                        ...ex,
                                        trackingDefinition: {
                                          ...ex.trackingDefinition,
                                          holdSeconds: v,
                                        },
                                      }));
                                    }}
                                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white"
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {unassignedCatalogIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-xs text-slate-400">Assign additional exercise:</span>
                        {unassignedCatalogIds.map((id) => (
                          <Button
                            key={id}
                            variant="secondary"
                            size="sm"
                            onClick={() => handleAddExercise(id)}
                            data-testid={`doctor-add-${id}`}
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{DEMO_EXERCISES[id].name}</span>
                          </Button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {cloudConfigured
                            ? 'Changes sync directly to Supabase (or queue locally if offline).'
                            : 'Demo storage mode: updates apply locally on this device.'}
                        </span>
                      </span>
                      <Button
                        size="lg"
                        className="shrink-0 whitespace-nowrap"
                        disabled={savingPlan}
                        onClick={() => void handleSavePlan()}
                        data-testid="doctor-save-plan-button"
                      >
                        <Save className="w-4 h-4" aria-hidden="true" />
                        <span>{savingPlan ? 'Saving Plan...' : 'Save Assigned Plan'}</span>
                      </Button>
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </Container>
  );
};
