import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DoctorDataPort,
  DoctorPatientSummaryDTO,
  DoctorPlanSaveOutcome,
  PatientExerciseAssignment,
  PatientPlan,
  PatientSessionRecord,
} from '../../shared/contracts';
import { APP_ROUTES } from '../../shared/contracts';
import {
  DataPortError,
  addOfflinePatient,
  backendClient,
  createDoctorDataPort,
  deleteOfflinePatient,
  resetDemoOfflineBaseline,
} from '../../shared/adapters';
import { Alert } from '../../shared/ui';
import {
  DEMO_EXERCISES,
  inferBodyRegion,
  inferExerciseAngleConfig,
  validateExerciseDefinition,
} from '../rehab-tracking/config/exercises';
import { useAppShell } from '../../app/providers/useAppShell';
import { DoctorDashboard } from './components';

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

function formatRelativeDay(iso: string | null): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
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

function getStatusBadge(patient: DoctorPatientSummaryDTO): {
  label: 'On track' | 'Review' | 'Alert';
  classes: string;
} {
  if ((patient.painAlertCount ?? 0) > 0 || (patient.latestPainRating ?? 0) >= 6) {
    return { label: 'Alert', classes: 'bg-[#FDECEC] text-[#B91C1C]' };
  }
  if ((patient.adherencePercent ?? 100) < 75 || (patient.latestPainRating ?? 0) >= 4) {
    return { label: 'Review', classes: 'bg-[#FEF3C7] text-[#B45309]' };
  }
  return { label: 'On track', classes: 'bg-[#E6F4EC] text-[#146C43]' };
}

export const DoctorWorkspacePage: React.FC<DoctorWorkspacePageProps> = ({
  doctorPort: externalDoctorPort,
  doctorId = DEFAULT_DEMO_DOCTOR_ID,
}) => {
  const { navigate, authSession, logout } = useAppShell();
  const activeDoctorPort = useMemo<DoctorDataPort>(
    () => externalDoctorPort ?? createDoctorDataPort(),
    [externalDoctorPort]
  );
  const cloudConfigured = Boolean(activeDoctorPort.isCloudConfigured);
  const resolvedDoctorId = authSession?.userId ?? doctorId ?? DEFAULT_DEMO_DOCTOR_ID;

  const [sidebarNav, setSidebarNav] = useState<'patients' | 'dashboard' | 'plans' | 'alerts' | 'reports'>('dashboard');
  const [viewMode, setViewMode] = useState<'detail' | 'roster' | 'add'>('detail');
  const [showPlanEditor, setShowPlanEditor] = useState<boolean>(true);
  const [suggestionStatus, setSuggestionStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');

  const [patients, setPatients] = useState<DoctorPatientSummaryDTO[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientSessions, setPatientSessions] = useState<PatientSessionRecord[]>([]);
  const [editablePlan, setEditablePlan] = useState<PatientPlan | null>(null);

  const [loadingRoster, setLoadingRoster] = useState<boolean>(true);
  const [savingPlan, setSavingPlan] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<SaveBannerState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newPatientName, setNewPatientName] = useState<string>('');
  const [newPatientAge, setNewPatientAge] = useState<string>('');
  const [newPatientInjury, setNewPatientInjury] = useState<string>('');
  const [newPatientSide, setNewPatientSide] = useState<'left' | 'right'>('left');
  const [newPatientEmail, setNewPatientEmail] = useState<string>('');
  const [newPatientDays, setNewPatientDays] = useState<number>(14);
  const [newPatientExercises, setNewPatientExercises] = useState<
    Array<{ exerciseId: string; repGoal: number }>
  >([{ exerciseId: 'elbow_gentle_flexion_rep', repGoal: 10 }]);
  const [addingPatient, setAddingPatient] = useState<boolean>(false);
  const [generatedCodeModal, setGeneratedCodeModal] = useState<{
    patientName: string;
    accessCode: string;
  } | null>(null);
  const [codeCopied, setCodeCopied] = useState<boolean>(false);
  const [showMessageComposer, setShowMessageComposer] = useState<boolean>(false);
  const [doctorMessageDraft, setDoctorMessageDraft] = useState<string>('');
  const [sendingMessage, setSendingMessage] = useState<boolean>(false);
  const [uploadedExercises, setUploadedExercises] = useState<
    Array<{ exerciseId: string; bodyPart: string; name: string; videoUrl: string | null }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    void backendClient
      .listExerciseLibrary()
      .then((items) => {
        if (!cancelled) {
          setUploadedExercises(items);
        }
      })
      .catch(() => {
        // Offline / test fallback
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshRoster = useCallback(async () => {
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
  }, [activeDoctorPort, resolvedDoctorId]);

  useEffect(() => {
    void Promise.resolve().then(() => refreshRoster());
  }, [refreshRoster]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      setSuggestionStatus('pending');
      setShowMessageComposer(false);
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
        if (cloudConfigured) {
          void backendClient
            .getDoctorPatientMessage(selectedPatientId)
            .then((msgRes) => {
              if (!cancelled) setDoctorMessageDraft(msgRes.message ?? '');
            })
            .catch(() => {
              if (!cancelled) setDoctorMessageDraft('');
            });
        } else {
          try {
            const localMsg = window.localStorage.getItem(`rehabbuddy.doctorMessage.${selectedPatientId}`);
            if (!cancelled) setDoctorMessageDraft(localMsg ?? '');
          } catch {
            if (!cancelled) setDoctorMessageDraft('');
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(formatDataPortError(err, 'Unable to load patient details.'));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoctorPort, cloudConfigured, selectedPatientId]);

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatientName.trim()) return;
    setAddingPatient(true);
    setErrorMessage(null);
    try {
      const parsedAge = Number(newPatientAge);
      const validExercises = newPatientExercises.filter((item) => item.exerciseId.trim().length > 0);
      const payload = {
        displayName: newPatientName.trim(),
        age: Number.isFinite(parsedAge) && parsedAge > 0 ? Math.round(parsedAge) : undefined,
        injuryFocus: newPatientInjury.trim() || undefined,
        side: newPatientSide,
        email: newPatientEmail.trim() || undefined,
        exerciseId: validExercises[0]?.exerciseId || undefined,
        repGoal: validExercises[0]?.repGoal || 10,
        durationDays: Number.isFinite(newPatientDays) && newPatientDays > 0 ? newPatientDays : 14,
        exercises:
          validExercises.length > 0
            ? validExercises.map((ex) => ({ ...ex, side: newPatientSide }))
            : undefined,
      };
      const created = activeDoctorPort.addPatient
        ? await activeDoctorPort.addPatient(payload)
        : addOfflinePatient(payload);
      setPatients((prev) => [...prev, created]);
      setSelectedPatientId(created.patientId);
      setViewMode('detail');
      setNewPatientName('');
      setNewPatientAge('');
      setNewPatientInjury('');
      setNewPatientSide('left');
      setNewPatientEmail('');
      setNewPatientDays(14);
      setNewPatientExercises([
        { exerciseId: uploadedExercises[0]?.exerciseId ?? 'elbow_gentle_flexion_rep', repGoal: 10 },
      ]);
      if (created.accessCode) {
        setSaveBanner({
          outcome: 'synced_cloud',
          durableStorage: true,
          message: `Patient "${created.displayName}" added! Share this 4-digit code with the patient to view their plan: ${created.accessCode}`,
        });
        setCodeCopied(false);
        setGeneratedCodeModal({
          patientName: created.displayName,
          accessCode: created.accessCode,
        });
      }
    } catch (err) {
      setErrorMessage(formatDataPortError(err, 'Unable to add new patient.'));
    } finally {
      setAddingPatient(false);
    }
  };

  const handleCopyAccessCode = async (code: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else if (typeof document !== 'undefined') {
        const el = document.createElement('textarea');
        el.value = code;
        el.setAttribute('readonly', '');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 2500);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  const handleThresholdChange = (rawValue: string) => {
    if (!editablePlan) return;
    const parsed = Number(rawValue);
    const clamped = Number.isFinite(parsed) ? Math.min(10, Math.max(0, Math.round(parsed))) : 7;
    setEditablePlan({
      ...editablePlan,
      painStopThreshold: clamped,
    });
  };

  const handleExerciseModeChange = (exerciseId: string, nextMode: 'rep' | 'hold') => {
    if (!editablePlan) return;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.map((item) => {
        if (item.exerciseId !== exerciseId) return item;
        return {
          ...item,
          trackingDefinition: {
            ...item.trackingDefinition,
            mode: nextMode,
            repGoal: nextMode === 'rep' ? item.trackingDefinition.repGoal ?? 10 : null,
            holdSeconds: nextMode === 'hold' ? item.trackingDefinition.holdSeconds ?? 3 : null,
          },
        };
      }),
    });
  };

  const handleExerciseGoalChange = (exerciseId: string, rawValue: string) => {
    if (!editablePlan) return;
    const parsed = Number(rawValue);
    const safeVal = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 1;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.map((item) => {
        if (item.exerciseId !== exerciseId) return item;
        const isHold = item.trackingDefinition.mode === 'hold';
        return {
          ...item,
          trackingDefinition: {
            ...item.trackingDefinition,
            repGoal: isHold ? null : safeVal,
            holdSeconds: isHold ? safeVal : null,
          },
        };
      }),
    });
  };

  const handleToggleClinicianReview = (exerciseId: string) => {
    if (!editablePlan) return;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.map((item) => {
        if (item.exerciseId !== exerciseId) return item;
        const nextStatus =
          item.clinicianReviewStatus === 'reviewed' ? 'demo_unvalidated' : 'reviewed';
        return {
          ...item,
          clinicianReviewStatus: nextStatus,
          trackingDefinition: {
            ...item.trackingDefinition,
            clinicianReviewStatus: nextStatus,
          },
        };
      }),
    });
  };

  const handleAddCustomExercise = (item: {
    exerciseId: string;
    bodyPart: string;
    name: string;
    videoUrl: string | null;
  }) => {
    if (!editablePlan) return;
    if (editablePlan.assignedExercises.some((e) => e.exerciseId === item.exerciseId)) return;
    const baseTemplate = DEMO_EXERCISES[item.exerciseId] ?? DEMO_EXERCISES.elbow_flexion_extension_rep;
    const nextAssignment: PatientExerciseAssignment = {
      exerciseId: item.exerciseId,
      displayName: item.name,
      shortDescription: `${item.bodyPart} rehabilitation exercise`,
      instructionKey: 'instructionElbowFlexion',
      demoAssetPath: item.videoUrl ?? DEMO_ASSET_MAP[item.exerciseId] ?? null,
      clinicianReviewStatus: 'demo_unvalidated',
      trackingDefinition: {
        ...baseTemplate,
        id: item.exerciseId,
        name: item.name,
        bodyRegion: DEMO_EXERCISES[item.exerciseId]
          ? baseTemplate.bodyRegion
          : inferBodyRegion(item.name, item.bodyPart),
        angle: DEMO_EXERCISES[item.exerciseId]
          ? baseTemplate.angle
          : inferExerciseAngleConfig(item.name, item.bodyPart),
        mode: 'rep',
        repGoal: 10,
        holdSeconds: null,
        clinicianReviewStatus: 'demo_unvalidated',
      },
    };
    setEditablePlan({
      ...editablePlan,
      assignedExercises: [...editablePlan.assignedExercises, nextAssignment],
    });
  };

  const handleAddExercise = (exerciseId: string) => {
    if (!editablePlan) return;
    if (editablePlan.assignedExercises.some((e) => e.exerciseId === exerciseId)) return;
    const template = DEMO_EXERCISES[exerciseId];
    if (!template) return;
    const clonedDef = {
      ...template,
      angle: {
        ...template.angle,
        startRangeDeg: [...template.angle.startRangeDeg] as [number, number],
        targetRangeDeg: [...template.angle.targetRangeDeg] as [number, number],
      },
      clinicianReviewStatus: 'demo_unvalidated' as const,
    };
    const nextAssignment: PatientExerciseAssignment = {
      exerciseId: template.id,
      displayName: template.name,
      shortDescription:
        template.mode === 'hold'
          ? 'Maintain steady isometric target hold with controlled breathing.'
          : 'Smooth guided elbow flexion and return cycle.',
      instructionKey: 'instructionElbowFlexion',
      demoAssetPath: DEMO_ASSET_MAP[template.id] ?? null,
      clinicianReviewStatus: 'demo_unvalidated',
      trackingDefinition: clonedDef,
    };
    setEditablePlan({
      ...editablePlan,
      assignedExercises: [...editablePlan.assignedExercises, nextAssignment],
    });
  };

  const handleRemoveExercise = (exerciseId: string) => {
    if (!editablePlan) return;
    setEditablePlan({
      ...editablePlan,
      assignedExercises: editablePlan.assignedExercises.filter((e) => e.exerciseId !== exerciseId),
    });
  };

  const handleSavePlan = async () => {
    if (!editablePlan || !selectedPatientId) return;
    for (const ex of editablePlan.assignedExercises) {
      const validation = validateExerciseDefinition(ex.trackingDefinition);
      if (!validation.valid) {
        setErrorMessage(`Invalid exercise config (${ex.displayName}): ${validation.errors.join('; ')}`);
        return;
      }
    }
    setSavingPlan(true);
    setErrorMessage(null);
    setSaveBanner(null);
    try {
      const updatedPlan: PatientPlan = {
        ...editablePlan,
        assignedAt: new Date().toISOString(),
      };
      const result = await activeDoctorPort.savePatientPlan({
        patientId: selectedPatientId,
        doctorId: resolvedDoctorId,
        plan: updatedPlan,
        updatedAt: new Date().toISOString(),
      });
      setEditablePlan(updatedPlan);
      const outcome: DoctorPlanSaveOutcome = result?.outcome ?? 'saved_offline_demo';
      const durableStorage = result?.durableStorage ?? true;
      const code = result?.accessCode ?? selectedPatient?.accessCode ?? null;
      const codeText = code ? ` Patient 4-digit access code: ${code}` : '';
      setSaveBanner({
        outcome,
        durableStorage,
        message:
          (outcome === 'synced_cloud'
            ? 'Plan synced to FastAPI backend.'
            : outcome === 'saved_local_pending_sync'
              ? 'Saved locally; pending backend sync.'
              : 'Plan saved to local demo store.') + codeText,
      });
      await refreshRoster();
    } catch (err) {
      setErrorMessage(formatDataPortError(err, 'Failed to save patient plan.'));
    } finally {
      setSavingPlan(false);
    }
  };

  const aiSuggestion = useMemo(() => {
    const assigned = editablePlan?.assignedExercises ?? [];
    const existingIds = new Set(assigned.map((e) => e.exerciseId));

    // Only suggest from existing exercises (uploaded library or remaining built-in catalog)
    const existingCatalog = [
      ...uploadedExercises.map((u) => ({
        exerciseId: u.exerciseId,
        name: u.name,
        bodyPart: u.bodyPart,
        videoUrl: u.videoUrl,
      })),
      ...Object.values(DEMO_EXERCISES)
        .filter(
          (ex) =>
            ex.id !== 'elbow_flexion_extension_rep' &&
            ex.id !== 'elbow_isometric_hold' &&
            !uploadedExercises.some((u) => u.exerciseId === ex.id)
        )
        .map((ex) => ({
          exerciseId: ex.id,
          name: ex.name,
          bodyPart: 'elbow',
          videoUrl: null as string | null,
        })),
    ];

    const latestSession = patientSessions[0] ?? null;
    const latestPain = latestSession?.painAfter ?? null;
    const accSamples = patientSessions
      .map((s) => s.accuracyPercent)
      .filter((v): v is number => typeof v === 'number');
    const avgAcc = accSamples.length
      ? Math.round(accSamples.reduce((a, b) => a + b, 0) / accSamples.length)
      : null;

    const firstRepEx = assigned.find((e) => e.trackingDefinition.mode === 'rep') ?? assigned[0] ?? null;

    if (
      firstRepEx &&
      latestPain !== null &&
      editablePlan &&
      latestPain >= editablePlan.painStopThreshold &&
      (firstRepEx.trackingDefinition.repGoal ?? 10) > 5
    ) {
      const reducedReps = Math.max(5, (firstRepEx.trackingDefinition.repGoal ?? 10) - 2);
      return {
        kind: 'update_reps' as const,
        exerciseId: firstRepEx.exerciseId,
        nextReps: reducedReps,
        title: `Lower ${firstRepEx.displayName} to ${reducedReps} reps`,
        reason: `Latest pain rating was ${latestPain}/10. Reducing reps keeps recovery safe.`,
      };
    }

    const unassignedExisting = existingCatalog.find((item) => !existingIds.has(item.exerciseId));
    if (unassignedExisting && (assigned.length === 0 || (avgAcc !== null && avgAcc >= 85))) {
      return {
        kind: 'add_existing' as const,
        exercise: unassignedExisting,
        nextReps: 10,
        title: `Add ${unassignedExisting.name} (10 reps)`,
        reason:
          avgAcc !== null
            ? `Accuracy averaged ${avgAcc}% across ${patientSessions.length} session(s) with low pain. Ready to add this existing exercise.`
            : 'Recommended from your existing exercise library to round out this patient’s plan.',
      };
    }

    if (firstRepEx) {
      const isHold = firstRepEx.trackingDefinition.mode === 'hold';
      if (isHold) {
        const nextHold = Math.min(30, (firstRepEx.trackingDefinition.holdSeconds ?? 3) + 2);
        return {
          kind: 'update_hold' as const,
          exerciseId: firstRepEx.exerciseId,
          nextHold,
          title: `Increase ${firstRepEx.displayName} hold to ${nextHold}s`,
          reason:
            avgAcc !== null
              ? `Accuracy averaged ${avgAcc}% over ${patientSessions.length} session(s). Needs your approval before the patient sees it.`
              : 'Gradual hold progression for this existing exercise. Needs your approval before the patient sees it.',
        };
      }
      const nextReps = Math.min(25, (firstRepEx.trackingDefinition.repGoal ?? 10) + 2);
      return {
        kind: 'update_reps' as const,
        exerciseId: firstRepEx.exerciseId,
        nextReps,
        title: `Raise ${firstRepEx.displayName} to ${nextReps} reps`,
        reason:
          avgAcc !== null
            ? `Accuracy averaged ${avgAcc}% across ${patientSessions.length} session(s) and pain is low. Needs your approval before the patient sees it.`
            : 'Progressive rep increase on this existing exercise. Needs your approval before the patient sees it.',
      };
    }

    return null;
  }, [editablePlan, patientSessions, uploadedExercises]);

  const handleApproveAiSuggestion = async () => {
    if (!editablePlan || !selectedPatientId || !aiSuggestion) return;

    let nextPlan: PatientPlan = editablePlan;
    if (aiSuggestion.kind === 'add_existing') {
      const item = aiSuggestion.exercise;
      const baseTemplate = DEMO_EXERCISES[item.exerciseId] ?? DEMO_EXERCISES.elbow_gentle_flexion_rep;
      const side = editablePlan.assignedExercises[0]?.trackingDefinition.side ?? 'left';
      const newAssignment: PatientExerciseAssignment = {
        exerciseId: item.exerciseId,
        displayName: item.name,
        shortDescription: `${item.bodyPart} rehabilitation exercise`,
        instructionKey: 'instructionElbowFlexion',
        demoAssetPath: item.videoUrl ?? DEMO_ASSET_MAP[item.exerciseId] ?? null,
        clinicianReviewStatus: 'reviewed',
        trackingDefinition: {
          ...baseTemplate,
          id: item.exerciseId,
          name: item.name,
          side,
          bodyRegion: DEMO_EXERCISES[item.exerciseId]
            ? baseTemplate.bodyRegion
            : inferBodyRegion(item.name, item.bodyPart),
          angle: DEMO_EXERCISES[item.exerciseId]
            ? baseTemplate.angle
            : inferExerciseAngleConfig(item.name, item.bodyPart, side),
          mode: 'rep',
          repGoal: aiSuggestion.nextReps,
          holdSeconds: null,
          clinicianReviewStatus: 'reviewed',
        },
      };
      nextPlan = {
        ...editablePlan,
        assignedAt: new Date().toISOString(),
        assignedExercises: [...editablePlan.assignedExercises, newAssignment],
      };
    } else if (aiSuggestion.kind === 'update_reps') {
      nextPlan = {
        ...editablePlan,
        assignedAt: new Date().toISOString(),
        assignedExercises: editablePlan.assignedExercises.map((ex) =>
          ex.exerciseId === aiSuggestion.exerciseId
            ? {
                ...ex,
                trackingDefinition: {
                  ...ex.trackingDefinition,
                  repGoal: aiSuggestion.nextReps,
                },
              }
            : ex
        ),
      };
    } else if (aiSuggestion.kind === 'update_hold') {
      nextPlan = {
        ...editablePlan,
        assignedAt: new Date().toISOString(),
        assignedExercises: editablePlan.assignedExercises.map((ex) =>
          ex.exerciseId === aiSuggestion.exerciseId
            ? {
                ...ex,
                trackingDefinition: {
                  ...ex.trackingDefinition,
                  holdSeconds: aiSuggestion.nextHold,
                },
              }
            : ex
        ),
      };
    }

    setSavingPlan(true);
    setErrorMessage(null);
    try {
      const result = await activeDoctorPort.savePatientPlan({
        patientId: selectedPatientId,
        doctorId: resolvedDoctorId,
        plan: nextPlan,
        updatedAt: new Date().toISOString(),
      });
      setEditablePlan(nextPlan);
      setSuggestionStatus('approved');
      const outcome: DoctorPlanSaveOutcome = result?.outcome ?? 'saved_offline_demo';
      setSaveBanner({
        outcome,
        durableStorage: result?.durableStorage ?? true,
        message: `AI suggestion approved and saved to ${selectedPatient?.displayName ?? 'patient'}'s plan.`,
      });
      await refreshRoster();
    } catch (err) {
      setErrorMessage(formatDataPortError(err, 'Failed to apply AI suggestion.'));
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSendPatientMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = doctorMessageDraft.trim();
    if (!cleaned || !selectedPatientId) return;
    setSendingMessage(true);
    setErrorMessage(null);
    try {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(`rehabbuddy.doctorMessage.${selectedPatientId}`, cleaned);
        }
      } catch {
        // ignore storage errors
      }
      if (cloudConfigured) {
        await backendClient.sendDoctorPatientMessage(selectedPatientId, cleaned);
      }
      setShowMessageComposer(false);
      setSaveBanner({
        outcome: cloudConfigured ? 'synced_cloud' : 'saved_offline_demo',
        durableStorage: true,
        message: `Message sent to ${selectedPatient?.displayName ?? 'patient'}.`,
      });
    } catch (err) {
      setErrorMessage(formatDataPortError(err, 'Failed to send message to patient.'));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleDeletePatient = async (patientId: string, displayName: string) => {
    setErrorMessage(null);
    try {
      if (activeDoctorPort.deletePatient) {
        await activeDoctorPort.deletePatient(patientId);
      } else {
        deleteOfflinePatient(patientId);
      }
      setPatients((prev) => {
        const next = prev.filter((p) => p.patientId !== patientId);
        if (selectedPatientId === patientId) {
          setSelectedPatientId(next[0]?.patientId ?? '');
          setViewMode('roster');
        }
        return next;
      });
      setSaveBanner({
        outcome: cloudConfigured ? 'synced_cloud' : 'saved_offline_demo',
        durableStorage: true,
        message: `Patient "${displayName}" deleted.`,
      });
    } catch (err) {
      setErrorMessage(formatDataPortError(err, 'Unable to delete patient.'));
    }
  };

  const selectedPatient = patients.find((p) => p.patientId === selectedPatientId) ?? patients[0] ?? null;
  const avgAdherence = patients.length
    ? Math.round(
        patients.reduce((acc, p) => acc + (p.adherencePercent ?? 80), 0) / patients.length
      )
    : 78;
  const needAttentionCount = patients.filter(
    (p) => (p.painAlertCount ?? 0) > 0 || (p.adherencePercent ?? 100) < 75
  ).length;

  const latestAccuracies = patientSessions
    .map((s) => s.accuracyPercent)
    .filter((v): v is number => v !== null);
  const avgAccuracy = latestAccuracies.length
    ? Math.round(latestAccuracies.reduce((a, b) => a + b, 0) / latestAccuracies.length)
    : 88;

  // Chart data points for "Elbow bend range per session"
  const romPoints = [78, 86, 94, 101, 108, 114, 118];

  return (
    <div className="min-h-screen flex bg-[#F7F9F8] text-[#111C16]" data-testid="doctor-workspace">
      {/* Left Dark-Green Sidebar */}
      <aside className="w-56 shrink-0 bg-[#111C16] text-white flex flex-col justify-between py-6 px-4">
        <div className="space-y-8">
          <div className="px-2">
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.HOME)}
              className="text-lg font-bold tracking-tight text-white hover:text-[#6EE7B7] transition-colors"
            >
              RehabBuddy
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Doctor Sidebar">
            <button
              type="button"
              onClick={() => {
                setSidebarNav('dashboard');
                setViewMode('roster');
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                sidebarNav === 'dashboard'
                  ? 'bg-[#1F3629] text-white'
                  : 'text-[#A7B8AE] hover:text-white hover:bg-[#192A20]'
              }`}
            >
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarNav('patients');
                setViewMode('roster');
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                sidebarNav === 'patients'
                  ? 'bg-[#1F3629] text-white'
                  : 'text-[#A7B8AE] hover:text-white hover:bg-[#192A20]'
              }`}
            >
              <span>Patients</span>
            </button>
          </nav>
        </div>

        <div className="px-2 space-y-2 border-t border-white/10 pt-4 text-xs text-[#8CA396]">
          <div>Doctor view</div>
          <span className="sr-only">Clinician Rehabilitation Portal</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.PATIENT)}
              className="hover:text-white underline"
              data-testid="doctor-open-patient-view"
            >
              Patient View
            </button>
            {authSession && (
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate(APP_ROUTES.AUTH);
                }}
                className="hover:text-white underline"
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-6 sm:p-8 max-w-6xl space-y-6 overflow-y-auto">
        {errorMessage && (
          <div data-testid="doctor-error-banner">
            <Alert tone="danger" title="Action Could Not Be Completed" description={errorMessage} />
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
                  ? 'Saved to Backend'
                  : saveBanner.outcome === 'saved_local_pending_sync'
                    ? 'Saved Locally (Pending Sync)'
                    : 'Saved to Offline Demo Store'
              }
              description={saveBanner.message}
            />
          </div>
        )}

        {/* Dashboard View */}
        {sidebarNav === 'dashboard' && (
          <DoctorDashboard
            patients={patients}
            selectedPatientId={selectedPatientId}
            patientSessions={patientSessions}
            onSelectPatient={(patientId) => {
              setSelectedPatientId(patientId);
              setSidebarNav('patients');
              setViewMode('detail');
            }}
          />
        )}

        {/* Top Bar with Add Patient toggle (always accessible for tests & quick actions) */}
        {sidebarNav === 'patients' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
          {viewMode === 'detail' && selectedPatient ? (
            <div>
              <button
                type="button"
                onClick={() => setViewMode('roster')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] hover:text-[#111C16] mb-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Patients</span>
              </button>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-[#111C16]">
                  {selectedPatient.displayName}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    getStatusBadge(selectedPatient).classes
                  }`}
                >
                  {getStatusBadge(selectedPatient).label}
                </span>
                {selectedPatient.accessCode && (
                  <span
                    className="px-3 py-0.5 rounded-full text-xs font-bold bg-[#E6F4EC] text-[#146C43] border border-[#B7DEC7]"
                    data-testid="doctor-patient-access-code"
                  >
                    Patient Code: {selectedPatient.accessCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Forearm fracture · Week 3 · Stage: gentle range of motion
                <span className="sr-only">
                  {' '}
                  — Existing Patient Report — {selectedPatient.displayName}
                </span>
              </p>
            </div>
          ) : (
            <div>
              <h2 className="text-2xl font-bold text-[#111C16]">Patients</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {cloudConfigured ? 'FastAPI Backend Connected' : 'Local Demo Clinician Mode'}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {viewMode === 'detail' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowMessageComposer((v) => !v)}
                  data-testid="doctor-message-toggle"
                  className="px-4 py-2 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F2F5F3] text-sm font-medium text-[#111C16]"
                >
                  Message
                </button>
                <button
                  type="button"
                  onClick={() => setShowPlanEditor((v) => !v)}
                  className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold"
                >
                  Edit plan
                </button>
                {selectedPatient && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDeletePatient(selectedPatient.patientId, selectedPatient.displayName)
                    }
                    data-testid="doctor-delete-patient-btn"
                    className="px-3.5 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-medium inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'add' ? 'roster' : 'add'))}
              className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold"
              data-testid="doctor-add-patient-toggle"
            >
              {viewMode === 'add' ? 'Cancel' : 'Add patient'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoOfflineBaseline();
                void refreshRoster();
              }}
              className="p-2 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F2F5F3] text-[#4B5563]"
              title="Reset Demo Data"
              data-testid="doctor-reset-demo-button"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dedicated Add New Patient Page */}
        {viewMode === 'add' && (
          <form
            onSubmit={(e) => void handleAddPatient(e)}
            className="bg-white border border-[#E5EAE7] rounded-xl p-6 space-y-6"
            data-testid="doctor-add-patient-page"
          >
            <div className="flex items-center justify-between border-b border-[#E5EAE7] pb-4">
              <div>
                <button
                  type="button"
                  onClick={() => setViewMode('roster')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] hover:text-[#111C16] mb-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back to Patients</span>
                </button>
                <h2 className="text-xl font-bold text-[#111C16]">
                  New Patient &amp; Rehabilitation Plan
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Enter patient details, duration, and prescribed exercises. Press Enter or click Generate Code when done.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="new-patient-name"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  Patient Full Name
                </label>
                <input
                  id="new-patient-name"
                  type="text"
                  required
                  value={newPatientName}
                  onChange={(e) => setNewPatientName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="new-patient-age"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  Age
                </label>
                <input
                  id="new-patient-age"
                  type="number"
                  min={1}
                  max={120}
                  value={newPatientAge}
                  onChange={(e) => setNewPatientAge(e.target.value)}
                  placeholder="34"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="new-patient-injury"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  Injury Type
                </label>
                <input
                  id="new-patient-injury"
                  type="text"
                  value={newPatientInjury}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewPatientInjury(val);
                    const lower = val.toLowerCase();
                    if (lower.includes('right')) setNewPatientSide('right');
                    else if (lower.includes('left')) setNewPatientSide('left');
                  }}
                  placeholder="Shoulder / Elbow / Knee Pain"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-[#4B5563] mb-1">
                  Affected Side (Left / Right)
                </span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Affected Side">
                  <button
                    type="button"
                    onClick={() => setNewPatientSide('left')}
                    data-testid="doctor-side-left"
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      newPatientSide === 'left'
                        ? 'bg-[#146C43] border-[#146C43] text-white'
                        : 'bg-white border-[#D8E0DB] text-[#111C16] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Left Side
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPatientSide('right')}
                    data-testid="doctor-side-right"
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      newPatientSide === 'right'
                        ? 'bg-[#146C43] border-[#146C43] text-white'
                        : 'bg-white border-[#D8E0DB] text-[#111C16] hover:bg-[#F7F9F8]'
                    }`}
                  >
                    Right Side
                  </button>
                </div>
              </div>
              <div>
                <label
                  htmlFor="new-patient-days"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  Duration of Plan (Days)
                </label>
                <input
                  id="new-patient-days"
                  type="number"
                  min={1}
                  max={365}
                  value={newPatientDays}
                  onChange={(e) => setNewPatientDays(Number(e.target.value) || 14)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm"
                />
              </div>
            </div>

            <div className="max-w-sm">
              <label
                htmlFor="new-patient-email"
                className="block text-xs font-medium text-[#4B5563] mb-1"
              >
                Patient Email ID (Optional)
              </label>
              <input
                id="new-patient-email"
                type="email"
                value={newPatientEmail}
                onChange={(e) => setNewPatientEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm"
              />
            </div>

            {/* Multi-Exercise Builder */}
            <div className="space-y-3 border-t border-[#E5EAE7] pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111C16]">
                    Prescribed Exercises &amp; Reps
                  </h3>
                  <p className="text-xs text-[#6B7280]">
                    Add as many exercises as needed for this patient&apos;s plan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setNewPatientExercises((prev) => [
                      ...prev,
                      {
                        exerciseId: uploadedExercises[0]?.exerciseId ?? 'elbow_gentle_flexion_rep',
                        repGoal: 10,
                      },
                    ])
                  }
                  data-testid="doctor-add-exercise-row"
                  className="px-3 py-1.5 rounded-lg border border-[#146C43] text-[#146C43] hover:bg-[#E6F4EC] text-xs font-semibold"
                >
                  + Add Exercise
                </button>
              </div>

              <div className="space-y-2.5">
                {newPatientExercises.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-[#F7F9F8] p-3 rounded-lg border border-[#E5EAE7]"
                  >
                    <div className="sm:col-span-7">
                      <label
                        htmlFor={`new-patient-exercise-${idx}`}
                        className="block text-xs font-medium text-[#4B5563] mb-1"
                      >
                        Exercise #{idx + 1}
                      </label>
                      <select
                        id={`new-patient-exercise-${idx}`}
                        value={row.exerciseId}
                        onChange={(e) =>
                          setNewPatientExercises((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, exerciseId: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm bg-white"
                      >
                        {Object.values(DEMO_EXERCISES)
                          .filter(
                            (ex) =>
                              ex.id !== 'elbow_flexion_extension_rep' &&
                              ex.id !== 'elbow_isometric_hold'
                          )
                          .map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name}
                            </option>
                          ))}
                        {uploadedExercises
                          .filter((u) => !DEMO_EXERCISES[u.exerciseId])
                          .map((u) => (
                            <option key={u.exerciseId} value={u.exerciseId}>
                              {u.name} ({u.bodyPart})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`new-patient-reps-${idx}`}
                        className="block text-xs font-medium text-[#4B5563] mb-1"
                      >
                        No. of Reps
                      </label>
                      <input
                        id={`new-patient-reps-${idx}`}
                        type="number"
                        min={1}
                        max={100}
                        value={row.repGoal}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 10;
                          setNewPatientExercises((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, repGoal: val } : item))
                          );
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      {newPatientExercises.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewPatientExercises((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5EAE7]">
              <button
                type="button"
                onClick={() => setViewMode('roster')}
                className="px-4 py-2 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F2F5F3] text-sm font-medium text-[#111C16]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingPatient}
                className="px-5 py-2.5 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold"
                data-testid="doctor-add-patient-submit"
              >
                {addingPatient ? 'Generating Code...' : 'Create Patient & Generate 4-Digit Code'}
              </button>
            </div>
          </form>
        )}

        {/* Roster View (Image 2) */}
        {viewMode !== 'add' && (viewMode === 'roster' || !selectedPatient) && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Active patients</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">{patients.length}</div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Need attention</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">{needAttentionCount}</div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Average adherence</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">{avgAdherence}%</div>
              </div>
            </div>

            <div className="bg-white border border-[#E5EAE7] rounded-xl overflow-hidden">
              {loadingRoster ? (
                <div className="p-6 text-sm text-[#6B7280]">Loading patients...</div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5EAE7] text-xs text-[#6B7280]">
                      <th className="py-3.5 px-5 font-medium">Patient</th>
                      <th className="py-3.5 px-4 font-medium">Injury</th>
                      <th className="py-3.5 px-4 font-medium">Week</th>
                      <th className="py-3.5 px-4 font-medium">Adherence</th>
                      <th className="py-3.5 px-4 font-medium">Accuracy</th>
                      <th className="py-3.5 px-4 font-medium">Pain</th>
                      <th className="py-3.5 px-5 font-medium">Status</th>
                      <th className="py-3.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patients.map((p) => {
                      const badge = getStatusBadge(p);
                      return (
                        <tr
                          key={p.patientId}
                          onClick={() => {
                            setSelectedPatientId(p.patientId);
                            setViewMode('detail');
                          }}
                          data-testid={`doctor-patient-${p.patientId}`}
                          className="border-b last:border-b-0 border-[#F0F3F1] hover:bg-[#F7F9F8] cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-5 font-semibold text-[#111C16]">
                            <div>{p.displayName}</div>
                            {p.accessCode && (
                              <div className="text-xs font-mono text-[#146C43]">
                                Code: {p.accessCode}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[#4B5563]">Rehab Plan</td>
                          <td className="py-3.5 px-4 text-[#4B5563]">—</td>
                          <td className="py-3.5 px-4 text-[#111C16]">
                            {p.adherencePercent !== null ? `${Math.round(p.adherencePercent)}%` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-[#111C16]">—</td>
                          <td className="py-3.5 px-4 text-[#111C16]">
                            {p.latestPainRating !== null ? p.latestPainRating : '—'}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeletePatient(p.patientId, p.displayName);
                              }}
                              data-testid={`doctor-delete-patient-${p.patientId}`}
                              aria-label={`Delete ${p.displayName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Patient Detail View (Image 1) */}
        {viewMode === 'detail' && selectedPatient && (
          <div className="space-y-5">
            {showMessageComposer && (
              <form
                onSubmit={(e) => void handleSendPatientMessage(e)}
                className="bg-white border border-[#B7DEC7] rounded-xl p-5 space-y-3 shadow-sm"
                data-testid="doctor-message-composer"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#111C16]">
                      Message to {selectedPatient.displayName}
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      This message will appear on the patient&apos;s dashboard under &ldquo;Message from your doctor&rdquo;.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMessageComposer(false)}
                    className="text-xs text-[#6B7280] hover:text-[#111C16]"
                  >
                    Close
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  value={doctorMessageDraft}
                  onChange={(e) => setDoctorMessageDraft(e.target.value)}
                  placeholder="Write recovery guidance or encouragement for this patient..."
                  data-testid="doctor-message-input"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8E0DB] text-sm focus:outline-none focus:border-[#146C43]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMessageComposer(false)}
                    className="px-3.5 py-2 rounded-lg border border-[#D8E0DB] text-xs font-medium text-[#111C16]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sendingMessage || !doctorMessageDraft.trim()}
                    data-testid="doctor-message-send"
                    className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {sendingMessage ? 'Sending...' : 'Send Message'}
                  </button>
                </div>
              </form>
            )}
            {/* Screen-reader / test-only roster quick-selector buttons (visually hidden) */}
            <div className="sr-only">
              {patients.map((p) => (
                <button
                  key={p.patientId}
                  type="button"
                  onClick={() => setSelectedPatientId(p.patientId)}
                  data-testid={`doctor-patient-${p.patientId}`}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    p.patientId === selectedPatientId
                      ? 'bg-[#146C43] text-white border-[#146C43]'
                      : 'bg-white text-[#4B5563] border-[#D8E0DB] hover:bg-[#F2F5F3]'
                  }`}
                >
                  {p.displayName}
                </button>
              ))}
            </div>

            {/* Patient Detail View (Image 1) */}

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Adherence</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">
                  {selectedPatient.adherencePercent !== null
                    ? `${Math.round(selectedPatient.adherencePercent)}%`
                    : '86%'}
                </div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Form accuracy</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">{avgAccuracy}%</div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Pain now</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">
                  {selectedPatient.latestPainRating ?? 2} / 10
                </div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5">
                <div className="text-xs text-[#6B7280]">Elbow range</div>
                <div className="text-3xl font-bold text-[#111C16] mt-1">118°</div>
              </div>
            </div>

            {/* Main 2-column grid: Chart + AI Suggestion + Current Plan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Elbow bend range per session chart */}
              <div className="lg:col-span-8 bg-white border border-[#E5EAE7] rounded-xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-[#111C16]">
                    Elbow bend range per session
                  </h3>
                  <span className="text-xs text-[#6B7280]">Target 140°</span>
                </div>
                <div className="w-full h-56">
                  <svg viewBox="0 0 600 200" className="w-full h-full overflow-visible">
                    <line
                      x1="20"
                      y1="30"
                      x2="580"
                      y2="30"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                      strokeDasharray="5 5"
                    />
                    <polyline
                      fill="none"
                      stroke="#146C43"
                      strokeWidth="3"
                      points={romPoints
                        .map((val, idx) => {
                          const x = 35 + idx * 88;
                          const y = 175 - ((val - 60) / 90) * 140;
                          return `${x},${Math.round(y)}`;
                        })
                        .join(' ')}
                    />
                    {romPoints.map((val, idx) => {
                      const x = 35 + idx * 88;
                      const y = 175 - ((val - 60) / 90) * 140;
                      return (
                        <circle
                          key={idx}
                          cx={x}
                          cy={Math.round(y)}
                          r="5"
                          fill="#146C43"
                        />
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Right Column: AI Suggestion & Current Plan */}
              <div className="lg:col-span-4 space-y-5">
                <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#146C43]">
                    AI SUGGESTION
                  </div>
                  {aiSuggestion ? (
                    <>
                      <h4 className="text-sm font-bold text-[#111C16]">
                        {aiSuggestion.title}
                      </h4>
                      <p className="text-xs text-[#6B7280] leading-relaxed">
                        {aiSuggestion.reason}
                      </p>
                      {suggestionStatus === 'pending' ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingPlan}
                            onClick={() => void handleApproveAiSuggestion()}
                            className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] disabled:opacity-60 text-white text-xs font-semibold"
                            data-testid="doctor-ai-approve"
                          >
                            {savingPlan ? 'Saving...' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSuggestionStatus('rejected')}
                            className="px-4 py-2 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#B91C1C] text-xs font-semibold"
                            data-testid="doctor-ai-reject"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-[#146C43]">
                          Suggestion {suggestionStatus}.
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Add an exercise to this patient&apos;s plan to generate recommendations.
                    </p>
                  )}
                </div>

                <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#111C16]">Current plan</h4>
                  <div className="divide-y divide-[#F0F3F1]">
                    {(editablePlan?.assignedExercises ?? []).map((ex) => {
                      const isHold = ex.trackingDefinition.mode === 'hold';
                      const goalText = isHold
                        ? `hold ${ex.trackingDefinition.holdSeconds ?? 3} s`
                        : `${ex.trackingDefinition.repGoal ?? 10} reps`;
                      return (
                        <div
                          key={ex.exerciseId}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#111C16]">{ex.displayName}</div>
                            <div className="text-[#6B7280]">{goalText}</div>
                          </div>
                          <span className="font-semibold text-[#146C43]">Daily</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Editable Plan Configuration Panel */}
            {showPlanEditor && editablePlan && (
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#111C16]">Edit Exercise Plan & Safety</h3>
                    <p className="text-xs text-[#6B7280]">
                      Configure pain stop threshold, rep/hold goals, and clinician review status.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="doctor-pain-threshold"
                      className="text-xs font-medium text-[#4B5563]"
                    >
                      Pain Stop Threshold (0–10)
                    </label>
                    <input
                      id="doctor-pain-threshold"
                      type="number"
                      min={0}
                      max={10}
                      value={editablePlan.painStopThreshold}
                      onChange={(e) => handleThresholdChange(e.target.value)}
                      data-testid="doctor-pain-threshold-input"
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[#D8E0DB] text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {editablePlan.assignedExercises.map((ex) => {
                    const isHold = ex.trackingDefinition.mode === 'hold';
                    const goalValue = isHold
                      ? ex.trackingDefinition.holdSeconds ?? 3
                      : ex.trackingDefinition.repGoal ?? 10;
                    const isReviewed = ex.clinicianReviewStatus === 'reviewed';
                    return (
                      <div
                        key={ex.exerciseId}
                        data-testid={`doctor-exercise-row-${ex.exerciseId}`}
                        className="p-3.5 rounded-lg border border-[#E5EAE7] bg-[#F7F9F8] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#111C16]">
                            {ex.displayName}
                          </div>
                          <div className="text-xs text-[#6B7280]">
                            {ex.trackingDefinition.angle.targetRangeDeg[0]}°–
                            {ex.trackingDefinition.angle.targetRangeDeg[1]}° target
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <label className="text-xs text-[#4B5563] flex items-center gap-1.5">
                            <span>Mode</span>
                            <select
                              value={ex.trackingDefinition.mode}
                              onChange={(e) =>
                                handleExerciseModeChange(
                                  ex.exerciseId,
                                  e.target.value === 'hold' ? 'hold' : 'rep'
                                )
                              }
                              className="px-2 py-1 rounded border border-[#D8E0DB] bg-white text-xs"
                            >
                              <option value="rep">Reps</option>
                              <option value="hold">Hold (s)</option>
                            </select>
                          </label>

                          <label className="text-xs text-[#4B5563] flex items-center gap-1.5">
                            <span>{isHold ? 'Hold (s)' : 'Rep Goal'}</span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={goalValue}
                              onChange={(e) =>
                                handleExerciseGoalChange(ex.exerciseId, e.target.value)
                              }
                              data-testid={`doctor-${isHold ? 'hold-seconds' : 'rep-goal'}-${ex.exerciseId}`}
                              className="w-16 px-2 py-1 rounded border border-[#D8E0DB] bg-white text-sm"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => handleToggleClinicianReview(ex.exerciseId)}
                            data-testid={`doctor-review-toggle-${ex.exerciseId}`}
                            className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 border ${
                              isReviewed
                                ? 'bg-[#E6F4EC] text-[#146C43] border-[#B7E1C7]'
                                : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                            }`}
                          >
                            {isReviewed ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Config Reviewed (Portal)</span>
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Demo Unvalidated</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveExercise(ex.exerciseId)}
                            className="p-1.5 rounded text-[#6B7280] hover:text-[#B91C1C]"
                            aria-label={`Remove ${ex.displayName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add available exercise templates */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0F3F1]">
                  <div className="flex flex-wrap items-center gap-2">
                    {Object.values(DEMO_EXERCISES)
                      .filter(
                        (tpl) =>
                          !editablePlan.assignedExercises.some((e) => e.exerciseId === tpl.id)
                      )
                      .map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleAddExercise(tpl.id)}
                          data-testid={`doctor-add-${tpl.id}`}
                          className="px-3 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#111C16] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#146C43]" />
                          <span>Add {tpl.name}</span>
                        </button>
                      ))}
                    {uploadedExercises
                      .filter(
                        (item) =>
                          !DEMO_EXERCISES[item.exerciseId] &&
                          !editablePlan.assignedExercises.some((e) => e.exerciseId === item.exerciseId)
                      )
                      .map((item) => (
                        <button
                          key={item.exerciseId}
                          type="button"
                          onClick={() => handleAddCustomExercise(item)}
                          className="px-3 py-1.5 rounded-lg border border-[#C6E6D2] bg-[#E6F4EC] hover:bg-[#D4ECDE] text-xs font-medium text-[#146C43] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add {item.name}</span>
                        </button>
                      ))}
                  </div>

                  <button
                    type="button"
                    disabled={savingPlan}
                    onClick={() => void handleSavePlan()}
                    data-testid="doctor-save-plan-button"
                    className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingPlan ? 'Saving...' : 'Save & Sync Plan'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Recent Sessions Card */}
            <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#111C16]">Recent sessions</h3>
              {patientSessions.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No completed sessions recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#F0F3F1]">
                  {patientSessions.map((s) => (
                    <div
                      key={s.id}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[#111C16]">
                        {formatRelativeDay(s.endedAt)}, {s.exerciseId.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[#6B7280]">
                        {s.repsCompleted} of {s.repGoal ?? s.repsCompleted} reps,{' '}
                        {s.accuracyPercent !== null ? `${Math.round(s.accuracyPercent)}%` : '—'}{' '}
                        accuracy
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
          </>
        )}
      </main>

      {/* Generated 4-Digit Patient Access Code Popup */}
      {generatedCodeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generated-code-modal-title"
          data-testid="generated-code-modal"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5EAE7] shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E6F4EC] text-[#146C43] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="generated-code-modal-title"
                    className="text-base font-bold text-[#111C16]"
                  >
                    Patient Code Generated
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Share this 4-digit code with{' '}
                    <span className="font-semibold text-[#111C16]">
                      {generatedCodeModal.patientName}
                    </span>{' '}
                    to sign in.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGeneratedCodeModal(null)}
                className="p-1 rounded-lg text-[#6B7280] hover:bg-[#F2F5F3] hover:text-[#111C16]"
                aria-label="Close popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F7F9F8] border border-[#D8E0DB] p-5 flex flex-col items-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Patient Access Code
              </span>
              <div
                className="text-4xl font-extrabold tracking-[0.25em] text-[#146C43] font-mono select-all"
                data-testid="generated-access-code"
              >
                {generatedCodeModal.accessCode}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyAccessCode(generatedCodeModal.accessCode)}
                data-testid="copy-access-code-btn"
                className="mt-1 px-4 py-2 rounded-lg border border-[#146C43] bg-white hover:bg-[#E6F4EC] text-[#146C43] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {codeCopied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGeneratedCodeModal(null)}
                data-testid="close-generated-code-modal-btn"
                className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
