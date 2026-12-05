import React, { useEffect, useRef, useState } from 'react';
import { useCamera } from '../../features/camera/hooks/useCamera';
import { PoseTrackingSurface } from '../../features/rehab-tracking/components/PoseTrackingSurface';
import { ExerciseReferenceVideoCard } from '../../features/rehab-tracking/components/ExerciseReferenceVideoCard';
import { CameraControls } from '../../features/camera/components/CameraControls';
import {
  ELBOW_FLEXION_EXTENSION_REP,
  inferBodyRegion,
  inferExerciseAngleConfig,
} from '../../features/rehab-tracking/config/exercises';
import { SetupChecklist } from '../../components/ui/SetupChecklist';
import { PrivacyBanner, MedicalDisclaimerBanner } from '../../components/ui/PrivacyBanner';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { Alert } from '../../shared/ui';
import { createPatientDataPort, backendClient } from '../../shared/adapters';
import { APP_ROUTES, type PatientExerciseAssignment, type TrackingSnapshot } from '../../shared/contracts';
import { useAppShell } from '../providers/useAppShell';
import {
  playCelebrationMusic,
  playCoachAudio,
  startContinuousVoiceListener,
  stopCoachAudio,
} from '../../features/i18n/elevenLabsCoach';
import { CheckCircle2, HeartPulse, Mic, Sparkles, Trophy, Volume2, VolumeX, X } from 'lucide-react';

const TRACKING_TIPS_SEEN_KEY = 'rehabbuddy.trackingTipsSeen';

/**
 * Tracking & Motion Engine Slot.
 * Renders a 70% / 30% side-by-side layout: live camera + pose tracking on the left,
 * and the allotted exercise reference video on the right.
 */
export const TrackingSlot: React.FC = () => {
  const { language, t, authSession, navigate } = useAppShell();
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const [allottedExercises, setAllottedExercises] = useState<PatientExerciseAssignment[]>([]);
  const [latestSnapshot, setLatestSnapshot] = useState<TrackingSnapshot | null>(null);
  const [painStopThreshold, setPainStopThreshold] = useState<number>(7);
  const [coachMessage, setCoachMessage] = useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = useState<boolean>(false);
  const [painStoppedSession, setPainStoppedSession] = useState<boolean>(false);
  const [autoCompleted, setAutoCompleted] = useState<boolean>(false);
  const [showCompletionPopup, setShowCompletionPopup] = useState<boolean>(false);
  const [painInputText, setPainInputText] = useState<string>('');
  const [adaptedTargetRange, setAdaptedTargetRange] = useState<[number, number] | null>(null);

  const introSpokenRef = useRef<boolean>(false);
  const prefetchedIntroRef = useRef<{ text: string; audioBase64: string | null } | null>(null);
  const lastFeedbackAtRef = useRef<number>(0);
  const completionHandledRef = useRef<boolean>(false);
  const sessionStartedAtRef = useRef<string>(new Date().toISOString());
  const latestAngleRef = useRef<number | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('exerciseId');
      if (fromUrl) return fromUrl;
    }
    return ELBOW_FLEXION_EXTENSION_REP.id;
  });
  const [showSetupTips, setShowSetupTips] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(TRACKING_TIPS_SEEN_KEY) !== 'true'
        : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let cancelled = false;
    const patientId = authSession?.userId ?? 'demo-patient-001';
    const port = createPatientDataPort();
    void Promise.all([
      port.getAssignedPlan(patientId).catch(() => null),
      backendClient.listExerciseLibrary().catch(() => []),
      backendClient.listExercises().catch(() => []),
    ]).then(([plan, library, definitions]) => {
      if (cancelled) return;
      const libVideoMap = new Map(library.map((item) => [item.exerciseId, item.videoUrl]));
      const assigned = (plan?.assignedExercises ?? []).map((ex) => ({
        ...ex,
        demoAssetPath: libVideoMap.get(ex.exerciseId) ?? ex.demoAssetPath,
      }));
      const assignedIds = new Set(assigned.map((a) => a.exerciseId));

      // Also include any newly uploaded exercises from backend library
      for (const item of library) {
        if (assignedIds.has(item.exerciseId)) continue;
        const def = definitions.find((d) => d.id === item.exerciseId) ?? {
          ...ELBOW_FLEXION_EXTENSION_REP,
          id: item.exerciseId,
          name: item.name,
          bodyRegion: inferBodyRegion(item.name, item.bodyPart),
          angle: inferExerciseAngleConfig(item.name, item.bodyPart),
          mode: item.mode,
          repGoal: item.repGoal,
          holdSeconds: item.holdSeconds,
        };
        assigned.push({
          exerciseId: item.exerciseId,
          displayName: item.name,
          shortDescription: `${item.bodyPart} exercise`,
          instructionKey: 'instructionElbowFlexion',
          demoAssetPath: item.videoUrl,
          clinicianReviewStatus: 'demo_unvalidated',
          trackingDefinition: def,
        });
      }

      if (plan?.painStopThreshold !== undefined) {
        setPainStopThreshold(plan.painStopThreshold);
      }
      if (assigned.length > 0) {
        setAllottedExercises(assigned);
        const fromUrl =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('exerciseId')
            : null;
        if (fromUrl && assigned.some((a) => a.exerciseId === fromUrl)) {
          setSelectedExerciseId(fromUrl);
        } else {
          setSelectedExerciseId(assigned[0].exerciseId);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authSession?.userId]);

  const activeAssignment = allottedExercises.find(
    (ex) => ex.exerciseId === selectedExerciseId
  );
  const activeDefinition = activeAssignment?.trackingDefinition ?? ELBOW_FLEXION_EXTENSION_REP;

  const {
    cameraState,
    devices,
    activeDeviceId,
    resolutionPreset,
    actualResolution,
    error,
    stream,
    startCamera,
    stopCamera,
    restartCamera,
    switchCamera,
    setResolutionPreset,
  } = useCamera();

  const dismissSetupTips = () => {
    setShowSetupTips(false);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(TRACKING_TIPS_SEEN_KEY, 'true');
      }
    } catch {
      // ignore storage errors
    }
  };

  // Prefetch exercise intro audio so it plays immediately inside the Start Camera click gesture
  useEffect(() => {
    let cancelled = false;
    prefetchedIntroRef.current = null;
    void backendClient
      .getCoachIntro({
        exerciseId: activeDefinition.id,
        language,
        patientName: authSession?.displayName,
        withAudio: !voiceMuted,
      })
      .then((res) => {
        if (!cancelled) {
          prefetchedIntroRef.current = { text: res.text, audioBase64: res.audioBase64 };
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeDefinition.id, language, authSession?.displayName, voiceMuted]);

  useEffect(() => {
    if (cameraState === 'active') {
      if (!introSpokenRef.current) {
        introSpokenRef.current = true;
        sessionStartedAtRef.current = new Date().toISOString();
        completionHandledRef.current = false;

        const cached = prefetchedIntroRef.current;
        if (cached) {
          setCoachMessage(cached.text);
          if (!voiceMuted) {
            void playCoachAudio(cached.audioBase64, cached.text, language);
          }
        } else {
          void backendClient
            .getCoachIntro({
              exerciseId: activeDefinition.id,
              language,
              patientName: authSession?.displayName,
              withAudio: !voiceMuted,
            })
            .then((res) => {
              setCoachMessage(res.text);
              if (!voiceMuted) {
                void playCoachAudio(res.audioBase64, res.text, language);
              }
            })
            .catch(() => {});
        }
      }
    } else if (cameraState === 'idle') {
      introSpokenRef.current = false;
      stopCoachAudio();
    }
  }, [cameraState, activeDefinition.id, language, authSession?.displayName, voiceMuted]);

  // Keep latestAngleRef in sync for hands-free voice range adaptation
  useEffect(() => {
    latestAngleRef.current = latestSnapshot?.angleDeg ?? null;
  }, [latestSnapshot?.angleDeg]);

  // Hands-free continuous voice listener active in background until reps are completed
  useEffect(() => {
    if (cameraState !== 'active' || autoCompleted) return;
    const stopListener = startContinuousVoiceListener(language, (spokenText) => {
      void backendClient
        .submitCoachVoiceTurn({
          transcript: spokenText,
          sessionId: backendClient.getLastTrackingSessionId(),
          exerciseId: activeDefinition.id,
          currentAngleDeg: latestAngleRef.current,
          painStopThreshold,
          language,
          withAudio: !voiceMuted,
        })
        .then((res) => {
          setCoachMessage(`"${res.transcript}" — ${res.replyText}`);
          if (res.intent === 'adapt_range' && res.adjustedTargetRange?.length === 2) {
            setAdaptedTargetRange([
              res.adjustedTargetRange[0],
              res.adjustedTargetRange[1],
            ]);
          }
          if (!voiceMuted) {
            void playCoachAudio(res.audioBase64, res.replyText, language);
          }
          if (res.shouldStop) {
            setPainStoppedSession(true);
            stopCamera();
          }
        })
        .catch(() => {});
    });
    return () => {
      stopListener();
    };
  }, [cameraState, autoCompleted, activeDefinition.id, painStopThreshold, language, voiceMuted, stopCamera]);

  // Live form correction + automatic completion when target reps/hold reached
  useEffect(() => {
    if (!latestSnapshot || cameraState !== 'active') return;

    const goalReached =
      latestSnapshot.status === 'completed' ||
      (activeDefinition.repGoal !== null &&
        latestSnapshot.repCount >= activeDefinition.repGoal) ||
      (activeDefinition.mode === 'hold' && latestSnapshot.holdComplete);

    if (goalReached && !completionHandledRef.current) {
      completionHandledRef.current = true;
      setAutoCompleted(true);
      setShowCompletionPopup(true);
      stopCamera();
      if (!voiceMuted) {
        playCelebrationMusic();
      }

      void backendClient
        .getCoachFeedback({
          exerciseId: activeDefinition.id,
          language,
          formStatus: 'correct',
          phase: 'complete',
          feedbackCode: 'EXERCISE_COMPLETE',
          angleDeg: latestSnapshot.angleDeg,
          repCount: latestSnapshot.repCount,
          repGoal: activeDefinition.repGoal,
          withAudio: !voiceMuted,
        })
        .then((res) => {
          setCoachMessage(res.text);
          if (!voiceMuted) {
            void playCoachAudio(res.audioBase64, res.text, language);
          }
        })
        .catch(() => {});

      const port = createPatientDataPort();
      const nowIso = new Date().toISOString();
      const pid = authSession?.userId ?? 'demo-patient-001';
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const todayKey = `rehabbuddy.completedToday.${pid}.${nowIso.slice(0, 10)}`;
          const raw = window.localStorage.getItem(todayKey);
          const arr: string[] = raw ? (JSON.parse(raw) as string[]) : [];
          if (!arr.includes(activeDefinition.id)) {
            arr.push(activeDefinition.id);
            window.localStorage.setItem(todayKey, JSON.stringify(arr));
          }
        }
      } catch {
        // ignore storage errors
      }
      void port
        .saveSession({
          id: `sess_${Date.now()}`,
          patientId: pid,
          exerciseId: activeDefinition.id,
          startedAt: sessionStartedAtRef.current,
          endedAt: nowIso,
          repsCompleted: latestSnapshot.repCount,
          repGoal: activeDefinition.repGoal,
          holdCompletedMs: latestSnapshot.holdElapsedMs,
          holdGoalMs: latestSnapshot.holdGoalMs,
          accuracyPercent: null,
          painBefore: 2,
          painAfter: 2,
          derivedDataConsentGranted: true,
          derivedDataConsentAt: nowIso,
          stopReason: 'completed',
          durationSeconds: Math.max(
            1,
            Math.round((Date.now() - new Date(sessionStartedAtRef.current).getTime()) / 1000)
          ),
        })
        .catch(() => {});
      return;
    }

    const needsCorrection =
      latestSnapshot.formStatus === 'incorrect' ||
      latestSnapshot.formStatus === 'needs-adjustment' ||
      latestSnapshot.feedbackCode === 'POSE_NOT_CLEAR';

    const nowMs = Date.now();
    if (needsCorrection && nowMs - lastFeedbackAtRef.current > 5000) {
      lastFeedbackAtRef.current = nowMs;
      void backendClient
        .getCoachFeedback({
          exerciseId: activeDefinition.id,
          language,
          formStatus: latestSnapshot.formStatus,
          phase: latestSnapshot.phase,
          feedbackCode: latestSnapshot.feedbackCode,
          angleDeg: latestSnapshot.angleDeg,
          repCount: latestSnapshot.repCount,
          repGoal: activeDefinition.repGoal,
          withAudio: !voiceMuted,
        })
        .then((res) => {
          setCoachMessage(res.text);
          if (!voiceMuted) {
            void playCoachAudio(res.audioBase64, res.text, language);
          }
        })
        .catch(() => {});
    }
  }, [latestSnapshot, cameraState, activeDefinition, language, voiceMuted, authSession?.userId, stopCamera]);

  useEffect(() => {
    return () => {
      stopCoachAudio();
    };
  }, []);

  const handlePainTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!painInputText.trim()) return;
    try {
      const res = await backendClient.submitCoachPainCheck({
        transcript: painInputText.trim(),
        exerciseId: activeDefinition.id,
        painStopThreshold,
        language,
        withAudio: !voiceMuted,
      });
      setCoachMessage(res.replyText);
      setPainInputText('');
      if (!voiceMuted) {
        void playCoachAudio(res.audioBase64, res.replyText, language);
      }
      if (res.shouldStop) {
        setPainStoppedSession(true);
        stopCamera();
      }
    } catch {
      setCoachMessage('Unable to evaluate pain check.');
    }
  };

  const handleStart = () => {
    dismissSetupTips();
    setAutoCompleted(false);
    setShowCompletionPopup(false);
    setPainStoppedSession(false);
    const cached = prefetchedIntroRef.current;
    if (cached && !voiceMuted && !introSpokenRef.current) {
      introSpokenRef.current = true;
      sessionStartedAtRef.current = new Date().toISOString();
      completionHandledRef.current = false;
      setCoachMessage(cached.text);
      void playCoachAudio(cached.audioBase64, cached.text, language);
    }
    startCamera(activeDeviceId || undefined);
  };

  const handleStop = () => {
    stopCoachAudio();
    stopCamera();
  };

  const handleToggleMirror = () => {
    setIsMirrored((prev) => !prev);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5EAE7]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <HeartPulse className="w-4 h-4 text-[#146C43]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#146C43]">
              {t.targetRegionBadge}
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#111C16]">
            {language === 'en' ? 'Camera & Pose Tracking' : 'कैमरा और पोज़ ट्रैकिंग'}
          </h2>
          <p className="text-xs text-[#6B7280]">
            {language === 'en'
              ? 'Upper-limb elbow rehabilitation pose tracking'
              : 'ऊपरी अंग कोहनी पुनर्वास पोज़ ट्रैकिंग'}
          </p>
        </div>

        {/* Selected Exercise Badge & Back to Today's Plan */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-3.5 py-1.5 rounded-lg bg-[#E6F4EC] border border-[#C6E6D2] text-xs font-semibold text-[#146C43]">
            {activeAssignment?.displayName ?? activeDefinition.name}
          </span>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              navigate(`${APP_ROUTES.PATIENT}?tab=plan`);
            }}
            className="px-3.5 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F2F5F3] text-xs font-medium text-[#111C16] transition-colors"
          >
            ← {language === 'hi' ? 'आज की योजना पर वापस जाएं' : "Back to Today's Plan"}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {error && <ErrorAlert error={error} t={t} onRetry={restartCamera} />}

        {/* 70% Camera (Left) + 30% Exercise Demo Video (Right) */}
        <section
          aria-label="Camera and Pose Tracking Viewport"
          className="w-full flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-10 gap-4 items-start">
            <div className="lg:col-span-7 min-w-0 flex flex-col gap-3">
              <PoseTrackingSurface
                stream={stream}
                cameraState={cameraState}
                definition={activeDefinition}
                t={t}
                isMirrored={isMirrored}
                onToggleMirror={handleToggleMirror}
                onSnapshotUpdate={setLatestSnapshot}
              />

              {/* Live Rep Counter & Adaptive Target Range */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-white border border-[#E5EAE7] px-4 py-3">
                  <div className="text-[11px] font-medium text-[#6B7280] uppercase">Reps</div>
                  <div className="text-xl font-bold text-[#111C16] mt-0.5">
                    {latestSnapshot?.repCount ?? 0}
                    {activeDefinition.repGoal !== null ? ` / ${activeDefinition.repGoal}` : ''}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#E5EAE7] px-4 py-3">
                  <div className="text-[11px] font-medium text-[#6B7280] uppercase">Angle</div>
                  <div className="text-xl font-bold text-[#111C16] mt-0.5">
                    {latestSnapshot?.angleDeg !== null && latestSnapshot?.angleDeg !== undefined
                      ? `${Math.round(latestSnapshot.angleDeg)}°`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#E5EAE7] px-4 py-3">
                  <div className="text-[11px] font-medium text-[#6B7280] uppercase">Target</div>
                  <div className="text-xl font-bold text-[#146C43] mt-0.5">
                    {(adaptedTargetRange ?? activeDefinition.angle.targetRangeDeg)[0]}°–
                    {(adaptedTargetRange ?? activeDefinition.angle.targetRangeDeg)[1]}°
                  </div>
                </div>
              </div>

              {((latestSnapshot &&
                (latestSnapshot.status === 'completed' ||
                  (activeDefinition.repGoal !== null &&
                    latestSnapshot.repCount >= activeDefinition.repGoal))) ||
                autoCompleted) && (
                  <div className="rounded-xl bg-[#E6F4EC] border border-[#C6E6D2] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[#146C43]">
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-bold">
                          Exercise Completed! ({latestSnapshot?.repCount ?? activeDefinition.repGoal ?? 0} reps)
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          Session saved automatically. Go back to Today&apos;s plan for your next exercise.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        navigate(`${APP_ROUTES.PATIENT}?tab=plan`);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-xs font-semibold"
                    >
                      Back to Today&apos;s Plan
                    </button>
                  </div>
                )}

              {painStoppedSession && (
                <Alert
                  tone="danger"
                  title="Session Stopped for Your Safety"
                  description="You reported pain above your safe threshold. Please rest and consult your doctor before resuming."
                />
              )}

              <CameraControls
                cameraState={cameraState}
                devices={devices}
                activeDeviceId={activeDeviceId}
                isMirrored={isMirrored}
                resolutionPreset={resolutionPreset}
                actualResolution={actualResolution}
                t={t}
                onStart={handleStart}
                onStop={handleStop}
                onRestart={restartCamera}
                onSwitchDevice={switchCamera}
                onToggleMirror={handleToggleMirror}
                onSelectPreset={setResolutionPreset}
              />

              {/* AI Voice Coach Bar (Gemini + Gnani STT/TTS) */}
              <div className="rounded-xl bg-white border border-[#E5EAE7] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#146C43] uppercase tracking-wider">
                    AI Physio Voice Coach (Gemini + Gnani)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                        cameraState === 'active' && !autoCompleted
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                      data-testid="auto-listening-status"
                    >
                      <Mic
                        className={`w-3.5 h-3.5 ${
                          cameraState === 'active' && !autoCompleted ? 'animate-pulse text-emerald-600' : ''
                        }`}
                      />
                      <span>
                        {cameraState === 'active' && !autoCompleted
                          ? language === 'hi'
                            ? 'बैकग्राउंड में सुन रहा है...'
                            : 'Listening automatically in background...'
                          : language === 'hi'
                            ? 'कैमरा शुरू होने पर अपने आप सुनेगा'
                            : 'Auto-listens when camera starts'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVoiceMuted((m) => !m)}
                      className="px-3 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#111C16] inline-flex items-center gap-1.5"
                    >
                      {voiceMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#146C43]" />
                      )}
                      <span>{voiceMuted ? 'Unmute Voice' : 'Mute Voice'}</span>
                    </button>
                  </div>
                </div>

                {coachMessage && (
                  <p className="text-xs text-[#111C16] bg-[#F7F9F8] border border-[#E5EAE7] rounded-lg p-2.5">
                    {coachMessage}
                  </p>
                )}

                <form onSubmit={(e) => void handlePainTextSubmit(e)} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={painInputText}
                    onChange={(e) => setPainInputText(e.target.value)}
                    placeholder="Or type how you feel (e.g. 'elbow hurts 8/10' or 'no pain')"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#D8E0DB] text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-semibold text-[#111C16]"
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>
            <div className="lg:col-span-3 min-w-0">
              <ExerciseReferenceVideoCard
                exerciseId={activeDefinition.id}
                exerciseName={activeAssignment?.displayName ?? activeDefinition.name}
                demoAssetPath={activeAssignment?.demoAssetPath}
                repGoal={activeDefinition.repGoal}
                holdSeconds={activeDefinition.holdSeconds}
              />
            </div>
          </div>
        </section>

        {showCompletionPopup && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exercise-completed-title"
            data-testid="exercise-completed-modal"
          >
            <div className="relative w-full max-w-md rounded-2xl bg-white border border-emerald-200 shadow-2xl p-7 text-center overflow-hidden">
              {/* Animated celebration confetti dots */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <span className="absolute top-5 left-8 w-3 h-3 rounded-full bg-amber-400 animate-bounce" />
                <span className="absolute top-8 right-10 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="absolute bottom-14 left-10 w-2.5 h-2.5 rounded-full bg-sky-400 animate-bounce" />
                <span className="absolute bottom-16 right-8 w-3 h-3 rounded-full bg-rose-400 animate-pulse" />
                <Sparkles className="absolute top-6 left-1/4 w-5 h-5 text-amber-400 animate-pulse" />
                <Sparkles className="absolute top-10 right-1/4 w-4 h-4 text-emerald-500 animate-bounce" />
              </div>

              <button
                type="button"
                onClick={() => setShowCompletionPopup(false)}
                aria-label="Close popup"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative mx-auto mb-4 w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
                <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-ping" />
                <Trophy className="relative w-10 h-10 text-emerald-600 animate-bounce" />
              </div>

              <h2
                id="exercise-completed-title"
                className="text-2xl font-extrabold text-[#111C16] tracking-tight"
              >
                {language === 'hi' ? 'अभ्यास पूरा हुआ!' : 'Exercise Completed!'}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#146C43]">
                {activeAssignment?.displayName ?? activeDefinition.name}
              </p>

              <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>
                  {latestSnapshot?.repCount ?? activeDefinition.repGoal ?? 0}
                  {activeDefinition.repGoal ? ` / ${activeDefinition.repGoal}` : ''} Reps Completed
                </span>
              </div>

              <p className="mt-3 text-xs text-[#4B5563]">
                {language === 'hi'
                  ? 'आपका सत्र सुरक्षित हो गया है। अगले अभ्यास के लिए आज की योजना पर वापस जाएं।'
                  : 'Great job! Your session has been saved automatically.'}
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowCompletionPopup(false);
                    stopCamera();
                    navigate(APP_ROUTES.PATIENT);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold shadow-sm"
                >
                  {language === 'hi' ? 'आज की योजना पर लौटें' : "Back to Today's Plan"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompletionPopup(false)}
                  className="px-5 py-2.5 rounded-xl border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-sm font-medium text-[#111C16]"
                >
                  {language === 'hi' ? 'बंद करें' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showSetupTips && cameraState !== 'active' && (
          <div className="space-y-3">
            <PrivacyBanner t={t} />
            <SetupChecklist t={t} />
            <MedicalDisclaimerBanner t={t} />
          </div>
        )}
      </div>
    </div>
  );
};
