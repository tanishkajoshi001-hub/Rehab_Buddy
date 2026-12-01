import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useAppShell } from '../../app/providers/useAppShell';
import type {
  PatientDataPort,
  PatientSessionRecord,
  RehabTrackingController,
  SupportedLanguage,
  TrackingSnapshot,
} from '../../shared/contracts';
import { Alert, Container } from '../../shared/ui';
import { MedicalDisclaimerBanner } from '../../components/ui/PrivacyBanner';
import {
  PatientVoiceCoach,
  getPatientTranslations,
  readStoredPatientLanguage,
  readStoredVoiceMuted,
  writeStoredPatientLanguage,
  type VoiceAvailabilityState,
} from '../i18n';
import { ProgressScreen } from '../progress';
import {
  DEMO_PATIENT_ID,
  MockPatientDataPort,
} from './demo/mockPatientDataPort';
import {
  HybridPatientDataPort,
  createPatientDataPort,
  isOfflineStorageVolatile,
  isSupabaseConfigured,
} from '../../shared/adapters';
import {
  MockRehabTrackingController,
  createMockRehabTrackingController,
} from './demo/mockRehabTrackingController';
import {
  mapTrackingResultToSessionRecord,
  persistSessionIfConsented,
} from './mappers/sessionRecordMapper';
import { evaluatePreSessionPain } from './safety/painSafety';
import {
  canEnterActiveSession,
  createInitialPatientWorkflow,
  reducePatientWorkflow,
} from './workflow/patientWorkflow';
import { DemoDataBanner } from './components/DemoDataBanner';
import { useCamera } from '../camera/hooks/useCamera';
import { createRehabTrackingController } from '../rehab-tracking';
import { LanguageWelcomeScreen } from './components/LanguageWelcomeScreen';
import { ConsentScreen } from './components/ConsentScreen';
import { AssignedPlanScreen } from './components/AssignedPlanScreen';
import { PreSessionPainScreen } from './components/PreSessionPainScreen';
import { CameraSetupScreen } from './components/CameraSetupScreen';
import { ActiveExerciseScreen } from './components/ActiveExerciseScreen';
import { PostSessionPainScreen } from './components/PostSessionPainScreen';
import { SessionSummaryScreen } from './components/SessionSummaryScreen';

export interface PatientExperiencePageProps {
  dataPort?: PatientDataPort;
  trackingController?: RehabTrackingController;
  patientId?: string;
}

function createClientSessionId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `patient_session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const PatientExperiencePage: React.FC<PatientExperiencePageProps> = ({
  dataPort,
  trackingController: externalController,
  patientId = DEMO_PATIENT_ID,
}) => {
  const { language, setLanguage, t } = useAppShell();
  const activeDataPort = useMemo(
    () => dataPort ?? createPatientDataPort(),
    [dataPort]
  );

  const hasCameraApi =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  const prefersMockByQuery =
    (typeof window !== 'undefined' &&
      ['1', 'true'].includes(new URLSearchParams(window.location.search).get('mock') ?? '')) ||
    !hasCameraApi;
  const [useMockMode, setUseMockMode] = useState<boolean>(prefersMockByQuery);

  const [internalLiveController] = useState<RehabTrackingController | null>(() =>
    externalController ? null : createRehabTrackingController()
  );
  const [internalMockController] = useState<RehabTrackingController | null>(() =>
    externalController ? null : createMockRehabTrackingController()
  );
  const activeController =
    externalController ?? (useMockMode ? internalMockController! : internalLiveController!);
  const isMockController = activeController instanceof MockRehabTrackingController;
  const isMockDataPort =
    activeDataPort instanceof MockPatientDataPort || !isSupabaseConfigured();

  const {
    cameraState,
    stream,
    startCamera,
    stopCamera,
  } = useCamera();

  const [workflow, dispatch] = useReducer(
    reducePatientWorkflow,
    readStoredPatientLanguage() ?? language,
    createInitialPatientWorkflow
  );
  const workflowRef = useRef(workflow);
  useEffect(() => {
    workflowRef.current = workflow;
  }, [workflow]);

  // Restore persisted patient language on initial mount and persist subsequent changes.
  const hasRestoredLangRef = useRef(false);
  useEffect(() => {
    if (!hasRestoredLangRef.current) {
      hasRestoredLangRef.current = true;
      const stored = readStoredPatientLanguage();
      if (stored && stored !== language) {
        setLanguage(stored);
        return;
      }
    }
    writeStoredPatientLanguage(language);
  }, [language, setLanguage]);

  const [voiceCoach] = useState<PatientVoiceCoach>(
    () => new PatientVoiceCoach({ language: readStoredPatientLanguage() ?? language })
  );
  const [voiceMuted, setVoiceMuted] = useState<boolean>(() => readStoredVoiceMuted());
  const [voiceAvailability, setVoiceAvailability] = useState<VoiceAvailabilityState>(() =>
    voiceCoach.getAvailability()
  );

  useEffect(() => {
    voiceCoach.setLanguage(language);
  }, [voiceCoach, language]);

  useEffect(() => {
    const unsubAvailability = voiceCoach.subscribeAvailability((availability) => {
      setVoiceAvailability(availability);
    });
    return () => {
      unsubAvailability();
      voiceCoach.dispose();
    };
  }, [voiceCoach]);

  const [snapshot, setSnapshot] = useState<TrackingSnapshot>(() =>
    activeController.getSnapshot()
  );
  const [planLoading, setPlanLoading] = useState<boolean>(false);
  const [setupStarted, setSetupStarted] = useState<boolean>(false);
  const [resumeBlockedReason, setResumeBlockedReason] = useState<string | null>(null);

  const [progressSessions, setProgressSessions] = useState<PatientSessionRecord[]>([]);
  const [progressLoading, setProgressLoading] = useState<boolean>(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [storageVolatileWarning, setStorageVolatileWarning] = useState<boolean>(() =>
    isOfflineStorageVolatile()
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const attachedVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveExerciseStartedRef = useRef<boolean>(false);
  const stopInFlightRef = useRef<boolean>(false);
  const postPainSubmittedRef = useRef<boolean>(false);
  const saveInFlightRef = useRef<boolean>(false);
  const persistedSessionIdsRef = useRef<Set<string>>(new Set());
  const activePlanRequestIdRef = useRef<number>(0);
  const activeProgressRequestIdRef = useRef<number>(0);

  const freezeAndStopController = useCallback(
    async (
      mode: 'goal' | 'stop',
      stopReason: 'user_stopped' | 'safety_stop_pain' | 'tracking_error' | 'camera_lost' = 'user_stopped'
    ) => {
      if (stopInFlightRef.current || workflowRef.current.sessionFrozen) {
        return;
      }
      stopInFlightRef.current = true;
      voiceCoach.cancel();
      try {
        const result = setupStarted ? await activeController.stop() : null;
        if (!isMockController) {
          stopCamera();
        }
        liveExerciseStartedRef.current = false;
        attachedVideoRef.current = null;
        if (mode === 'goal' && result) {
          dispatch({ type: 'GOAL_REACHED', result });
        } else {
          dispatch({
            type: 'STOP_SESSION',
            stopReason,
            result,
          });
        }
      } catch {
        if (!isMockController) {
          stopCamera();
        }
        dispatch({
          type: 'STOP_SESSION',
          stopReason: 'tracking_error',
          result: null,
        });
      } finally {
        stopInFlightRef.current = false;
      }
    },
    [activeController, isMockController, setupStarted, stopCamera, voiceCoach]
  );

  // Subscribe to controller snapshots and dispose internally owned controller on teardown.
  useEffect(() => {
    const unsubscribe = activeController.subscribe((nextSnap) => {
      if (workflowRef.current.sessionFrozen) {
        return;
      }
      setSnapshot(nextSnap);
      const currentState = workflowRef.current.state;

      if (
        currentState === 'CAMERA_SETUP' ||
        currentState === 'READY' ||
        currentState === 'TRACKING_DEGRADED'
      ) {
        if (nextSnap.status === 'ready' || nextSnap.status === 'tracking') {
          dispatch({ type: 'TRACKING_STATUS_UPDATED', ready: true, degraded: false });
        } else if (
          nextSnap.status === 'no_person' ||
          nextSnap.status === 'low_confidence' ||
          nextSnap.formStatus === 'insufficient_data'
        ) {
          dispatch({ type: 'TRACKING_STATUS_UPDATED', ready: false, degraded: true });
        } else if (nextSnap.status === 'error') {
          if (currentState === 'TRACKING_DEGRADED') {
            void freezeAndStopController('stop', 'camera_lost');
          } else {
            dispatch({
              type: 'CAMERA_SETUP_FAILED',
              errorCode: nextSnap.errorCode ?? 'TRACKING_ERROR',
            });
          }
        }
        return;
      }

      if (currentState === 'ACTIVE') {
        if (nextSnap.status === 'error') {
          void freezeAndStopController('stop', 'camera_lost');
          return;
        }
        if (
          nextSnap.status === 'no_person' ||
          nextSnap.status === 'low_confidence' ||
          nextSnap.formStatus === 'insufficient_data'
        ) {
          voiceCoach.cancel();
          const activeTranslations = getPatientTranslations(workflowRef.current.language);
          const degradedPhrase =
            (nextSnap.feedbackCode && activeTranslations.p06.feedbackCodes[nextSnap.feedbackCode]) ??
            activeTranslations.p07.degradedTitle;
          voiceCoach.speak(degradedPhrase, { code: nextSnap.feedbackCode ?? 'DEGRADED' });
          dispatch({ type: 'TRACKING_INTERRUPTED' });
          return;
        }
        if (
          nextSnap.status === 'completed' ||
          nextSnap.phase === 'complete' ||
          nextSnap.feedbackCode === 'EXERCISE_COMPLETE' ||
          nextSnap.holdComplete
        ) {
          void freezeAndStopController('goal');
          return;
        }
        if (nextSnap.feedbackCode) {
          const activeTranslations = getPatientTranslations(workflowRef.current.language);
          const phrase = activeTranslations.p06.feedbackCodes[nextSnap.feedbackCode];
          if (phrase) {
            voiceCoach.speak(phrase, { code: nextSnap.feedbackCode });
          }
        }
        return;
      }

      if (currentState === 'PAUSED' && nextSnap.status === 'error') {
        void freezeAndStopController('stop', 'camera_lost');
      }
    });

    return () => {
      unsubscribe();
    };
  }, [activeController, freezeAndStopController, voiceCoach]);

  useEffect(() => {
    const handleOnline = () => {
      if (activeDataPort instanceof HybridPatientDataPort) {
        void activeDataPort.flushPendingSync(patientId);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [activeDataPort, patientId]);

  useEffect(() => {
    return () => {
      if (internalLiveController) {
        void internalLiveController.dispose();
      }
      if (internalMockController) {
        void internalMockController.dispose();
      }
    };
  }, [internalLiveController, internalMockController]);

  // Synchronize live webcam MediaStream and re-attach controller media whenever
  // CameraSetupScreen (P05) unmounts and ActiveExerciseScreen (P06) mounts new DOM refs.
  useEffect(() => {
    if (isMockController || !setupStarted) return;

    const currentState = workflow.state;
    if (
      cameraState === 'permission_denied' ||
      cameraState === 'unavailable' ||
      cameraState === 'error'
    ) {
      if (currentState === 'CAMERA_SETUP' || currentState === 'READY') {
        dispatch({ type: 'CAMERA_SETUP_FAILED', errorCode: cameraState.toUpperCase() });
      } else if (
        currentState === 'ACTIVE' ||
        currentState === 'PAUSED' ||
        currentState === 'TRACKING_DEGRADED'
      ) {
        void freezeAndStopController('stop', 'camera_lost');
      }
      return;
    }

    if (cameraState === 'interrupted' && currentState === 'ACTIVE') {
      activeController.pause('CAMERA_INTERRUPTED');
      dispatch({ type: 'TRACKING_INTERRUPTED' });
      return;
    }

    const isSessionView =
      currentState === 'CAMERA_SETUP' ||
      currentState === 'READY' ||
      currentState === 'ACTIVE' ||
      currentState === 'PAUSED' ||
      currentState === 'TRACKING_DEGRADED';

    if (!isSessionView || cameraState !== 'active' || !stream) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !workflow.selectedExercise) return;

    const needsMediaAttach =
      attachedVideoRef.current !== video || video.srcObject !== stream;
    const needsExerciseStart = !liveExerciseStartedRef.current;
    if (!needsMediaAttach && !needsExerciseStart) return;

    let cancelled = false;
    const exerciseDef = workflow.selectedExercise.trackingDefinition;

    async function syncLiveMedia() {
      try {
        if (video!.srcObject !== stream) {
          video!.srcObject = stream;
        }
        try {
          await video!.play();
        } catch {
          // Ignore autoplay promise interruptions
        }
        if (cancelled) return;

        if (needsMediaAttach) {
          await activeController.attachMedia(video!, canvas!);
          attachedVideoRef.current = video;
        }
        if (cancelled) return;

        if (needsExerciseStart) {
          liveExerciseStartedRef.current = true;
          await activeController.startExercise(exerciseDef);
          const latest = activeController.getSnapshot();
          setSnapshot(latest);
          if (latest.status === 'ready' || latest.status === 'tracking') {
            dispatch({ type: 'TRACKING_STATUS_UPDATED', ready: true, degraded: false });
          }
        }
      } catch {
        if (!cancelled) {
          liveExerciseStartedRef.current = false;
          dispatch({ type: 'CAMERA_SETUP_FAILED', errorCode: 'CAMERA_INIT_FAILED' });
        }
      }
    }

    void syncLiveMedia();
    return () => {
      cancelled = true;
    };
  }, [
    activeController,
    cameraState,
    freezeAndStopController,
    isMockController,
    setupStarted,
    stream,
    workflow.selectedExercise,
    workflow.state,
  ]);

  const loadAssignedPlan = useCallback(async () => {
    const requestId = ++activePlanRequestIdRef.current;
    setPlanLoading(true);
    try {
      const loadedPlan = await activeDataPort.getAssignedPlan(patientId);
      if (activePlanRequestIdRef.current === requestId) {
        dispatch({ type: 'PLAN_LOADED', plan: loadedPlan });
      }
    } catch {
      if (activePlanRequestIdRef.current === requestId) {
        dispatch({ type: 'PLAN_LOAD_FAILED', errorCode: 'PLAN_LOAD_FAILED' });
      }
    } finally {
      if (activePlanRequestIdRef.current === requestId) {
        setPlanLoading(false);
      }
    }
  }, [activeDataPort, patientId]);

  const loadProgressSessions = useCallback(async () => {
    const requestId = ++activeProgressRequestIdRef.current;
    setProgressLoading(true);
    setProgressError(null);
    try {
      const records = await activeDataPort.listSessions(patientId);
      if (activeProgressRequestIdRef.current === requestId) {
        setProgressSessions(records);
      }
    } catch {
      if (activeProgressRequestIdRef.current === requestId) {
        setProgressError('PROGRESS_LOAD_FAILED');
      }
    } finally {
      if (activeProgressRequestIdRef.current === requestId) {
        setProgressLoading(false);
      }
    }
  }, [activeDataPort, patientId]);

  const persistRecordOnce = useCallback(
    async (record: PatientSessionRecord) => {
      if (!record.derivedDataConsentGranted) {
        return;
      }
      if (
        saveInFlightRef.current ||
        persistedSessionIdsRef.current.has(record.id) ||
        workflowRef.current.saveStatus === 'saved'
      ) {
        return;
      }
      saveInFlightRef.current = true;
      dispatch({ type: 'MARK_SAVE_STARTED' });
      try {
        const outcome = await persistSessionIfConsented(activeDataPort, record);
        setStorageVolatileWarning(isOfflineStorageVolatile());
        if (outcome === 'saved') {
          persistedSessionIdsRef.current.add(record.id);
          dispatch({ type: 'MARK_SAVE_SUCCEEDED' });
        }
      } catch {
        setStorageVolatileWarning(isOfflineStorageVolatile());
        dispatch({ type: 'MARK_SAVE_FAILED', errorCode: 'SAVE_SESSION_FAILED' });
      } finally {
        saveInFlightRef.current = false;
      }
    },
    [activeDataPort]
  );

  // Keep global shell language synchronized while honoring local patient selection.
  const activeLanguage: SupportedLanguage = language;
  const pt = getPatientTranslations(activeLanguage);

  const handleLanguageSelect = (nextLanguage: SupportedLanguage) => {
    setLanguage(nextLanguage);
    writeStoredPatientLanguage(nextLanguage);
    dispatch({ type: 'SELECT_LANGUAGE', language: nextLanguage });
  };

  const handleContinueFromLanguage = () => {
    writeStoredPatientLanguage(activeLanguage);
    dispatch({
      type: 'SELECT_LANGUAGE',
      language: activeLanguage,
      nextState: 'WELCOME',
    });
  };

  const handleSubmitConsent = ({
    cameraConsentGranted,
    derivedDataConsentGranted,
  }: {
    cameraConsentGranted: boolean;
    derivedDataConsentGranted: boolean;
  }) => {
    dispatch({
      type: 'SET_CONSENT',
      cameraConsentGranted,
      derivedDataConsentGranted,
      timestamp: new Date().toISOString(),
    });
    if (cameraConsentGranted) {
      void loadAssignedPlan();
    }
  };

  const handleReturnToPlan = () => {
    voiceCoach.cancel();
    if (!isMockController) {
      stopCamera();
    }
    setSetupStarted(false);
    setResumeBlockedReason(null);
    attachedVideoRef.current = null;
    liveExerciseStartedRef.current = false;
    stopInFlightRef.current = false;
    postPainSubmittedRef.current = false;
    dispatch({ type: 'RETURN_TO_PLAN' });
  };

  const handleRetryPlan = () => {
    handleReturnToPlan();
    void loadAssignedPlan();
  };

  const handleStartCameraSetup = async () => {
    if (!workflow.selectedExercise || !videoRef.current || !canvasRef.current) {
      return;
    }
    setSetupStarted(true);
    setResumeBlockedReason(null);
    stopInFlightRef.current = false;
    liveExerciseStartedRef.current = false;
    attachedVideoRef.current = null;

    if (!isMockController) {
      await startCamera();
      return;
    }

    try {
      if (attachedVideoRef.current !== videoRef.current) {
        await activeController.attachMedia(videoRef.current, canvasRef.current);
        attachedVideoRef.current = videoRef.current;
      }
      await activeController.startExercise(workflow.selectedExercise.trackingDefinition);
      const latest = activeController.getSnapshot();
      setSnapshot(latest);
      if (latest.status === 'ready' || latest.status === 'tracking') {
        dispatch({ type: 'TRACKING_STATUS_UPDATED', ready: true, degraded: false });
      }
    } catch {
      dispatch({ type: 'CAMERA_SETUP_FAILED', errorCode: 'CAMERA_INIT_FAILED' });
    }
  };

  const handleRetryCameraSetup = async () => {
    attachedVideoRef.current = null;
    liveExerciseStartedRef.current = false;
    dispatch({ type: 'RETRY_CAMERA_SETUP' });
    await handleStartCameraSetup();
  };

  const handleSwitchTrackingMode = () => {
    if (externalController) return;
    if (!isMockController) {
      stopCamera();
    }
    setSetupStarted(false);
    attachedVideoRef.current = null;
    liveExerciseStartedRef.current = false;
    setUseMockMode((prev) => !prev);
    if (workflow.state === 'SETUP_ERROR' || workflow.state === 'READY') {
      dispatch({ type: 'RETRY_CAMERA_SETUP' });
    }
  };

  const handleStartExercise = () => {
    if (!canEnterActiveSession(workflow)) {
      return;
    }
    setResumeBlockedReason(null);
    dispatch({ type: 'START_EXERCISE' });
  };

  const handlePauseExercise = () => {
    voiceCoach.cancel();
    activeController.pause('SESSION_PAUSED');
    dispatch({ type: 'PAUSE_EXERCISE' });
  };

  const handleToggleVoiceMute = () => {
    const nextMuted = !voiceMuted;
    voiceCoach.setMuted(nextMuted);
    setVoiceMuted(nextMuted);
  };

  const handleReplayVoice = (guidanceText: string) => {
    voiceCoach.speak(guidanceText, { code: snapshot.feedbackCode ?? 'REPLAY', forceReplay: true });
  };

  const handleResumeExercise = async () => {
    const painEval = evaluatePreSessionPain(
      workflow.prePainRating,
      workflow.plan?.painStopThreshold
    );
    if (!painEval.allowedToProceed) {
      setResumeBlockedReason(painEval.failureReason ?? 'PAIN_THRESHOLD_REACHED');
      return;
    }

    setResumeBlockedReason(null);
    if (workflow.state === 'PAUSED') {
      await activeController.resume();
    }
    dispatch({ type: 'RESUME_EXERCISE' });
  };

  const handleSubmitPostPain = (painRating: number) => {
    if (
      workflowRef.current.state !== 'POST_CHECK' ||
      postPainSubmittedRef.current ||
      !workflow.plan ||
      !workflow.selectedExercise
    ) {
      return;
    }
    postPainSubmittedRef.current = true;
    const sessionId = createClientSessionId();
    dispatch({ type: 'SUBMIT_POST_PAIN', painRating, sessionId });

    if (
      workflow.derivedDataConsentGranted === true &&
      workflow.trackingResult !== null &&
      workflow.prePainRating !== null
    ) {
      const stopReasonOverride =
        workflow.stopReason && workflow.stopReason !== workflow.trackingResult.stopReason
          ? workflow.stopReason
          : null;
      const record = mapTrackingResultToSessionRecord({
        id: sessionId,
        plan: workflow.plan,
        assignment: workflow.selectedExercise,
        result: workflow.trackingResult,
        painBefore: workflow.prePainRating,
        painAfter: painRating,
        derivedDataConsentGranted: true,
        derivedDataConsentAt: workflow.derivedDataConsentAt,
        stopReasonOverride,
      });
      void persistRecordOnce(record);
    }
  };

  const handleOpenProgress = () => {
    dispatch({ type: 'OPEN_PROGRESS' });
    void loadProgressSessions();
  };

  const handleDemoSetupSimulate = (
    scenario: 'no_person' | 'low_confidence' | 'ready' | 'error'
  ) => {
    if (!(activeController instanceof MockRehabTrackingController)) return;
    if (scenario === 'no_person') {
      activeController.emitMockSnapshot({
        status: 'no_person',
        formStatus: 'insufficient_data',
        feedbackCode: 'PERSON_NOT_VISIBLE',
        missingLandmarks: ['person'],
      });
    } else if (scenario === 'low_confidence') {
      activeController.emitMockSnapshot({
        status: 'low_confidence',
        formStatus: 'insufficient_data',
        feedbackCode: 'POSE_NOT_CLEAR',
        missingLandmarks: ['LEFT_ELBOW', 'LEFT_WRIST'],
      });
    } else if (scenario === 'ready') {
      activeController.emitMockSnapshot({
        status: 'ready',
        formStatus: 'not_evaluated',
        feedbackCode: 'MOVE_TOWARD_TARGET',
        missingLandmarks: [],
        errorCode: null,
      });
    } else if (scenario === 'error') {
      activeController.emitMockSnapshot({
        status: 'error',
        errorCode: 'CAMERA_DEVICE_ERROR',
      });
    }
  };

  const handleDemoSessionAction = (
    action:
      | 'advance_progress'
      | 'out_of_range'
      | 'pose_not_clear'
      | 'person_lost'
      | 'tracking_restored'
      | 'goal_complete'
      | 'camera_error'
  ) => {
    if (!(activeController instanceof MockRehabTrackingController)) return;

    if (action === 'advance_progress') {
      activeController.advanceDemoProgress();
      return;
    }
    if (action === 'out_of_range') {
      activeController.emitMockSnapshot({
        status: 'tracking',
        formStatus: 'incorrect',
        phase: 'outbound',
        angleDeg: 112,
        feedbackCode: 'FORM_OUT_OF_RANGE',
        missingLandmarks: [],
      });
      return;
    }
    if (action === 'pose_not_clear') {
      activeController.emitMockSnapshot({
        status: 'low_confidence',
        formStatus: 'insufficient_data',
        feedbackCode: 'POSE_NOT_CLEAR',
        missingLandmarks: ['LEFT_WRIST'],
      });
      return;
    }
    if (action === 'person_lost') {
      activeController.emitMockSnapshot({
        status: 'no_person',
        formStatus: 'insufficient_data',
        feedbackCode: 'PERSON_NOT_VISIBLE',
        missingLandmarks: ['person'],
      });
      return;
    }
    if (action === 'tracking_restored') {
      activeController.emitMockSnapshot({
        status: 'ready',
        formStatus: 'not_evaluated',
        feedbackCode: 'MOVE_TOWARD_TARGET',
        missingLandmarks: [],
        errorCode: null,
      });
      return;
    }
    if (action === 'goal_complete') {
      const def = workflow.selectedExercise?.trackingDefinition;
      activeController.emitMockSnapshot({
        status: 'completed',
        formStatus: 'correct',
        phase: 'complete',
        repCount: def?.repGoal ?? snapshot.repCount,
        holdElapsedMs:
          def?.holdSeconds !== null && def?.holdSeconds !== undefined
            ? def.holdSeconds * 1000
            : snapshot.holdElapsedMs,
        holdComplete: def?.mode === 'hold',
        feedbackCode: 'EXERCISE_COMPLETE',
        missingLandmarks: [],
      });
      return;
    }
    if (action === 'camera_error') {
      activeController.emitMockSnapshot({
        status: 'error',
        errorCode: 'CAMERA_LOST',
      });
    }
  };

  const voiceAvailableForLanguage =
    activeLanguage === 'hi'
      ? voiceAvailability.hindiVoiceAvailable
      : voiceAvailability.englishVoiceAvailable;

  return (
    <Container maxWidth="md" className="px-0 py-2 flex flex-col gap-5">
      {(isMockDataPort || isMockController) && <DemoDataBanner pt={pt} />}
      {storageVolatileWarning && (
        <div data-testid="patient-storage-volatile-warning">
          <Alert
            tone="warning"
            title={
              activeLanguage === 'hi'
                ? 'ब्राउज़र स्टोरेज पूर्ण — अस्थायी मेमोरी सक्रिय'
                : 'Storage Quota Full — Volatile Memory Mode'
            }
            description={
              activeLanguage === 'hi'
                ? 'डिवाइस स्टोरेज भर जाने के कारण हालिया सत्र डेटा केवल वर्तमान सत्र की मेमोरी में सुरक्षित है और पेज रीलोड करने पर नहीं बचेगा।'
                : 'Browser storage quota was exceeded. Recent records are held in memory only and will not survive a page reload.'
            }
          />
        </div>
      )}

      {(workflow.state === 'LANGUAGE' || workflow.state === 'WELCOME') && (
        <LanguageWelcomeScreen
          mode={workflow.state}
          language={activeLanguage}
          pt={pt}
          onSelectLanguage={handleLanguageSelect}
          onContinueFromLanguage={handleContinueFromLanguage}
          onBackToLanguage={() => dispatch({ type: 'GO_TO_LANGUAGE' })}
          onAcknowledgeWelcome={() => dispatch({ type: 'ACKNOWLEDGE_WELCOME' })}
        />
      )}

      {(workflow.state === 'CONSENT' || workflow.state === 'EXIT') && (
        <ConsentScreen
          mode={workflow.state}
          pt={pt}
          initialCameraConsent={workflow.cameraConsentGranted}
          initialDerivedDataConsent={workflow.derivedDataConsentGranted}
          onSubmitConsent={handleSubmitConsent}
          onExitWithoutConsent={() => dispatch({ type: 'EXIT_AT_CONSENT' })}
          onReturnToConsent={() => dispatch({ type: 'RETURN_TO_CONSENT' })}
          onBackToWelcome={() => dispatch({ type: 'GO_TO_LANGUAGE' })}
        />
      )}

      {(workflow.state === 'PLAN' ||
        workflow.state === 'EMPTY_PLAN' ||
        workflow.state === 'LOAD_ERROR') && (
        <AssignedPlanScreen
          pt={pt}
          loading={planLoading}
          state={workflow.state}
          plan={workflow.plan}
          onRetryLoad={handleRetryPlan}
          onSelectExercise={(exerciseId) =>
            dispatch({ type: 'SELECT_EXERCISE', exerciseId })
          }
          onViewProgress={handleOpenProgress}
        />
      )}

      {(workflow.state === 'PRE_CHECK' || workflow.state === 'SAFETY_BLOCKED') &&
        workflow.plan &&
        workflow.selectedExercise && (
          <PreSessionPainScreen
            mode={workflow.state}
            pt={pt}
            plan={workflow.plan}
            selectedExercise={workflow.selectedExercise}
            errorCode={workflow.errorCode}
            onSubmitPrePain={(painRating) =>
              dispatch({ type: 'SUBMIT_PRE_PAIN', painRating })
            }
            onBackToPlan={handleReturnToPlan}
          />
        )}

      {(workflow.state === 'CAMERA_SETUP' ||
        workflow.state === 'READY' ||
        workflow.state === 'SETUP_ERROR') &&
        workflow.selectedExercise && (
          <CameraSetupScreen
            mode={workflow.state}
            pt={pt}
            selectedExercise={workflow.selectedExercise}
            snapshot={snapshot}
            setupStarted={setupStarted}
            isMockController={isMockController}
            errorCode={workflow.errorCode}
            videoRef={videoRef}
            canvasRef={canvasRef}
            onStartCameraSetup={() => void handleStartCameraSetup()}
            onStartExercise={handleStartExercise}
            onRetrySetup={() => void handleRetryCameraSetup()}
            onStopSetup={() => void freezeAndStopController('stop', 'user_stopped')}
            onBackToPlan={handleReturnToPlan}
            canSwitchTrackingMode={!externalController}
            onSwitchTrackingMode={handleSwitchTrackingMode}
            onDemoSimulate={handleDemoSetupSimulate}
          />
        )}

      {(workflow.state === 'ACTIVE' ||
        workflow.state === 'PAUSED' ||
        workflow.state === 'TRACKING_DEGRADED' ||
        workflow.state === 'GOAL_REACHED' ||
        workflow.state === 'STOPPED') &&
        workflow.selectedExercise && (
          <ActiveExerciseScreen
            mode={workflow.state}
            pt={pt}
            selectedExercise={workflow.selectedExercise}
            snapshot={snapshot}
            stopReason={workflow.stopReason}
            resumeBlockedReason={resumeBlockedReason}
            isMockController={isMockController}
            voiceMuted={voiceMuted}
            voiceAvailableForLanguage={voiceAvailableForLanguage}
            videoRef={videoRef}
            canvasRef={canvasRef}
            onPause={handlePauseExercise}
            onResume={() => void handleResumeExercise()}
            onStop={(reason) => void freezeAndStopController('stop', reason)}
            onProceedToPostPain={() => dispatch({ type: 'PROCEED_TO_POST_CHECK' })}
            onToggleVoiceMute={handleToggleVoiceMute}
            onReplayVoice={handleReplayVoice}
            onDemoAction={handleDemoSessionAction}
          />
        )}

      {workflow.state === 'POST_CHECK' &&
        workflow.plan &&
        workflow.selectedExercise && (
          <PostSessionPainScreen
            pt={pt}
            plan={workflow.plan}
            selectedExercise={workflow.selectedExercise}
            stopReason={workflow.stopReason}
            errorCode={workflow.errorCode}
            onSubmitPostPain={handleSubmitPostPain}
          />
        )}

      {workflow.state === 'SUMMARY' && (
        <SessionSummaryScreen
          pt={pt}
          language={activeLanguage}
          selectedExercise={workflow.selectedExercise}
          sessionRecord={workflow.sessionRecord}
          trackingResult={workflow.trackingResult}
          prePainRating={workflow.prePainRating}
          postPainRating={workflow.postPainRating}
          painAlert={workflow.painAlert}
          stopReason={workflow.stopReason}
          derivedDataConsentGranted={workflow.derivedDataConsentGranted}
          saveStatus={workflow.saveStatus}
          onRetrySave={() => {
            if (workflow.sessionRecord) {
              void persistRecordOnce(workflow.sessionRecord);
            }
          }}
          onViewProgress={handleOpenProgress}
          onBackToPlan={handleReturnToPlan}
        />
      )}

      {workflow.state === 'PROGRESS' && (
        <ProgressScreen
          pt={pt}
          language={activeLanguage}
          loading={progressLoading}
          error={progressError}
          sessions={progressSessions}
          hasLatestSummary={workflow.sessionRecord !== null}
          onRetry={() => void loadProgressSessions()}
          onBackToPlan={handleReturnToPlan}
          onBackToSummary={() => dispatch({ type: 'OPEN_SUMMARY' })}
        />
      )}

      <MedicalDisclaimerBanner t={t} />
    </Container>
  );
};
