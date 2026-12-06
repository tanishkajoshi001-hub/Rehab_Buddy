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
  isCoachAudioPlaying,
  playCelebrationMusic,
  playCoachAudio,
  startContinuousGnaniVoiceListener,
  stopCoachAudio,
  unlockCoachAudio,
} from '../../features/i18n/elevenLabsCoach';
import { CheckCircle2, HeartPulse, Mic, Sparkles, Trophy, Volume2, VolumeX, X } from 'lucide-react';

const TRACKING_TIPS_SEEN_KEY = 'rehabbuddy.trackingTipsSeen';

function getPostureBannerInfo(
  formStatus: TrackingSnapshot['formStatus'] | undefined,
  feedbackCode: string | null | undefined,
  language: 'en' | 'hi'
): { tone: 'good' | 'warn' | 'bad' | 'neutral'; label: string; tip: string } {
  const hi = language === 'hi';
  if (feedbackCode === 'POSTURE_TORSO_LEAN') {
    return {
      tone: 'bad',
      label: hi ? 'मुद्रा सुधारें: शरीर झुक रहा है' : 'Poor Form: Torso Leaning',
      tip: hi
        ? 'सुधार कैसे करें: अपनी पीठ सीधी रखें, कोर को हल्का कसें और केवल लक्ष्य जोड़ को हिलाएं।'
        : 'How to improve: Keep your back upright, brace your core, and move only the target joint.',
    };
  }
  if (feedbackCode === 'POSTURE_SHOULDER_HIKE') {
    return {
      tone: 'bad',
      label: hi ? 'मुद्रा सुधारें: कंधा ऊपर उठ रहा है' : 'Poor Form: Shoulder Hiking',
      tip: hi
        ? 'सुधार कैसे करें: दोनों कंधों को कानों से दूर नीचे की ओर आराम से बराबर रखें।'
        : 'How to improve: Relax both shoulders down away from your ears and keep them level.',
    };
  }
  if (feedbackCode === 'POSTURE_HIP_TILT') {
    return {
      tone: 'bad',
      label: hi ? 'मुद्रा सुधारें: कूल्हे झुक रहे हैं' : 'Poor Form: Uneven Hips',
      tip: hi
        ? 'सुधार कैसे करें: दोनों तरफ से कमर को सीधा और स्थिर रखें।'
        : 'How to improve: Keep your pelvis level and steady on both sides.',
    };
  }
  if (feedbackCode === 'POSTURE_ELBOW_DRIFT') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म सुधारें: कोहनी बाहर जा रही है' : 'Form Needs Adjustment: Elbow Drifting',
      tip: hi
        ? 'सुधार कैसे करें: ऊपरी बांह को पसलियों के पास टिकाकर रखें और केवल कोहनी मोड़ें।'
        : 'How to improve: Tuck your upper arm close to your ribs and bend only at the elbow.',
    };
  }
  if (feedbackCode === 'POSTURE_KNEE_BENT') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म सुधारें: घुटना मुड़ रहा है' : 'Form Needs Adjustment: Knee Bending',
      tip: hi
        ? 'सुधार कैसे करें: पैर उठाते समय घुटने को बिल्कुल सीधा रखें।'
        : 'How to improve: Keep your leg straight and gently lock your knee as you lift.',
    };
  }
  if (feedbackCode === 'POSTURE_ARM_BENT') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म सुधारें: बांह मुड़ रही है' : 'Form Needs Adjustment: Keep Arm Straight',
      tip: hi
        ? 'सुधार कैसे करें: पेंडुलम स्विंग के दौरान अपनी बांह को ढीला और सीधा रखें।'
        : 'How to improve: Relax your shoulder and keep your arm straight as it swings gently.',
    };
  }
  if (feedbackCode === 'FORM_TOO_FAST') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म सुधारें: गति बहुत तेज़ है' : 'Form Needs Adjustment: Moving Too Fast',
      tip: hi
        ? 'सुधार कैसे करें: बेहतर नियंत्रण और सुरक्षा के लिए धीरे-धीरे अभ्यास करें।'
        : 'How to improve: Slow down and control each repetition smoothly.',
    };
  }
  if (feedbackCode === 'FORM_OVERSHOOT') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म सुधारें: कोण लक्ष्य से आगे है' : 'Form Needs Adjustment: Past Target Angle',
      tip: hi
        ? 'सुधार कैसे करें: थोड़ा वापस आकर निर्धारित लक्ष्य कोण के भीतर रहें।'
        : 'How to improve: Ease back slightly to stay within your safe target angle.',
    };
  }
  if (formStatus === 'incorrect' || formStatus === 'needs-adjustment') {
    return {
      tone: 'warn',
      label: hi ? 'फॉर्म में सुधार की आवश्यकता' : 'Form Needs Adjustment',
      tip: hi
        ? 'सुधार कैसे करें: शरीर को सीधा रखें और धीरे-धीरे लक्ष्य कोण की ओर बढ़ें।'
        : 'How to improve: Keep your posture upright and move smoothly toward the target angle.',
    };
  }
  if (formStatus === 'correct') {
    return {
      tone: 'good',
      label: hi ? 'बढ़िया फॉर्म' : 'Good Form',
      tip: hi
        ? 'मुद्रा सही है—इसी तरह नियंत्रित गति से जारी रखें।'
        : 'Posture is aligned—keep moving with smooth control.',
    };
  }
  return {
    tone: 'neutral',
    label: hi ? 'मुद्रा जांच तैयार' : 'Posture Check Ready',
    tip: hi
      ? 'कैमरा शुरू होने पर लाइव मुद्रा और फॉर्म की जांच अपने आप होगी।'
      : 'Strict posture and form analysis runs automatically once camera starts.',
  };
}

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
  const [latestPainRating, setLatestPainRating] = useState<number | null>(null);
  const [showPainBeforeModal, setShowPainBeforeModal] = useState<boolean>(false);
  const [painBeforeRating, setPainBeforeRating] = useState<number | null>(null);
  const [painAfterRating, setPainAfterRating] = useState<number | null>(null);
  const [adaptedTargetRange, setAdaptedTargetRange] = useState<[number, number] | null>(null);

  const introSpokenRef = useRef<boolean>(false);
  const prefetchedIntroRef = useRef<{ text: string; audioBase64: string | null } | null>(null);
  const lastFeedbackAtRef = useRef<number>(0);
  const lastFeedbackCodeRef = useRef<string | null>(null);
  const feedbackInFlightRef = useRef<boolean>(false);
  const completionHandledRef = useRef<boolean>(false);
  const sessionSavedRef = useRef<boolean>(false);
  const completedRepsRef = useRef<{ reps: number; holdMs: number; holdGoalMs: number | null }>({
    reps: 0,
    holdMs: 0,
    holdGoalMs: null,
  });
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

  // Hands-free two-way Gnani STT + Gemini + Gnani TTS voice loop while camera is active
  useEffect(() => {
    if (cameraState !== 'active' || autoCompleted) return;
    let inFlight = false;
    const stopListener = startContinuousGnaniVoiceListener(
      (wavBlob) => {
        if (inFlight) return;
        inFlight = true;
        void backendClient
          .submitCoachVoiceAudio({
            audioBlob: wavBlob,
            sessionId: backendClient.getLastTrackingSessionId(),
            exerciseId: activeDefinition.id,
            currentAngleDeg: latestAngleRef.current,
            painStopThreshold,
            language,
            withAudio: !voiceMuted,
          })
          .then((res) => {
            if (!res.transcript || !res.replyText) return;
            setCoachMessage(`"${res.transcript}" — ${res.replyText}`);
            if (typeof res.painRating === 'number') {
              setLatestPainRating(res.painRating);
            }
            if (res.intent === 'adapt_range' && res.adjustedTargetRange?.length === 2) {
              setAdaptedTargetRange([
                res.adjustedTargetRange[0],
                res.adjustedTargetRange[1],
              ]);
            }
            if (!voiceMuted) {
              void playCoachAudio(res.audioBase64, res.replyText, language, res.contentType);
            }
            if (res.shouldStop) {
              setPainStoppedSession(true);
              stopCamera();
            }
          })
          .catch(() => {})
          .finally(() => {
            inFlight = false;
          });
      },
      (micErr) => {
        setCoachMessage(`Microphone access needed for two-way voice: ${micErr}`);
      }
    );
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
      sessionSavedRef.current = false;
      completedRepsRef.current = {
        reps: latestSnapshot.repCount,
        holdMs: latestSnapshot.holdElapsedMs,
        holdGoalMs: latestSnapshot.holdGoalMs,
      };
      setAutoCompleted(true);
      setPainAfterRating(latestPainRating);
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
      return;
    }

    const needsCorrection =
      latestSnapshot.formStatus === 'incorrect' ||
      latestSnapshot.formStatus === 'needs-adjustment' ||
      latestSnapshot.feedbackCode === 'POSE_NOT_CLEAR';

    const nowMs = Date.now();
    const currentCode = latestSnapshot.feedbackCode ?? null;
    const isNewFault = currentCode !== null && currentCode !== lastFeedbackCodeRef.current;
    const cooldownMs = isNewFault ? 6000 : 12000;

    if (
      needsCorrection &&
      !feedbackInFlightRef.current &&
      !isCoachAudioPlaying() &&
      nowMs - lastFeedbackAtRef.current > cooldownMs
    ) {
      feedbackInFlightRef.current = true;
      lastFeedbackAtRef.current = nowMs;
      lastFeedbackCodeRef.current = currentCode;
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
        .then(async (res) => {
          setCoachMessage(res.text);
          if (!voiceMuted) {
            await playCoachAudio(res.audioBase64, res.text, language);
          }
        })
        .catch(() => {})
        .finally(() => {
          feedbackInFlightRef.current = false;
          lastFeedbackAtRef.current = Date.now();
        });
    }
  }, [latestSnapshot, cameraState, activeDefinition, language, voiceMuted, latestPainRating, authSession?.userId, stopCamera]);

  useEffect(() => {
    return () => {
      stopCoachAudio();
    };
  }, []);

  const handlePainTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!painInputText.trim()) return;
    try {
      const res = await backendClient.submitCoachVoiceTurn({
        transcript: painInputText.trim(),
        sessionId: backendClient.getLastTrackingSessionId(),
        exerciseId: activeDefinition.id,
        currentAngleDeg: latestAngleRef.current,
        painStopThreshold,
        language,
        withAudio: !voiceMuted,
      });
      setCoachMessage(`"${res.transcript}" — ${res.replyText}`);
      setPainInputText('');
      if (typeof res.painRating === 'number') {
        setLatestPainRating(res.painRating);
      }
      if (res.intent === 'adapt_range' && res.adjustedTargetRange?.length === 2) {
        setAdaptedTargetRange([res.adjustedTargetRange[0], res.adjustedTargetRange[1]]);
      }
      if (!voiceMuted) {
        void playCoachAudio(res.audioBase64, res.replyText, language, res.contentType);
      }
      if (res.shouldStop) {
        setPainStoppedSession(true);
        stopCamera();
      }
    } catch {
      setCoachMessage('Unable to evaluate pain check. Make sure the backend server is restarted.');
    }
  };

  const persistCompletedSession = (finalPainAfter: number) => {
    if (sessionSavedRef.current) return;
    sessionSavedRef.current = true;
    const port = createPatientDataPort();
    const nowIso = new Date().toISOString();
    const pid = authSession?.userId ?? 'demo-patient-001';
    void port
      .saveSession({
        id: `sess_${Date.now()}`,
        patientId: pid,
        exerciseId: activeDefinition.id,
        startedAt: sessionStartedAtRef.current,
        endedAt: nowIso,
        repsCompleted: completedRepsRef.current.reps,
        repGoal: activeDefinition.repGoal,
        holdCompletedMs: completedRepsRef.current.holdMs,
        holdGoalMs: completedRepsRef.current.holdGoalMs,
        accuracyPercent: null,
        painBefore: painBeforeRating ?? 0,
        painAfter: finalPainAfter,
        derivedDataConsentGranted: true,
        derivedDataConsentAt: nowIso,
        stopReason: 'completed',
        durationSeconds: Math.max(
          1,
          Math.round((Date.now() - new Date(sessionStartedAtRef.current).getTime()) / 1000)
        ),
      })
      .catch(() => {});
  };

  const launchCameraNow = () => {
    unlockCoachAudio();
    dismissSetupTips();
    setAutoCompleted(false);
    setShowCompletionPopup(false);
    setPainStoppedSession(false);
    setLatestPainRating(null);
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

  const handleStart = () => {
    setPainBeforeRating(0);
    setShowPainBeforeModal(true);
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
              navigate(APP_ROUTES.PATIENT);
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

              {(() => {
                const posture = getPostureBannerInfo(
                  latestSnapshot?.formStatus,
                  latestSnapshot?.feedbackCode,
                  language
                );
                const toneClasses =
                  posture.tone === 'bad'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : posture.tone === 'warn'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : posture.tone === 'good'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700';
                return (
                  <div
                    className={`rounded-xl border px-4 py-2.5 text-xs flex flex-col gap-0.5 ${toneClasses}`}
                    data-testid="live-posture-banner"
                  >
                    <div className="font-bold">{posture.label}</div>
                    <div>{posture.tip}</div>
                  </div>
                );
              })()}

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
                        navigate(APP_ROUTES.PATIENT);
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
                  description="Your pain is severe or above your safe limit. Please end the exercise now, rest, and talk to your doctor before resuming."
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
                  <div className="text-xs text-[#111C16] bg-[#F7F9F8] border border-[#E5EAE7] rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span>{coachMessage}</span>
                    {latestPainRating !== null && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                        Pain Rated: {latestPainRating}/10
                      </span>
                    )}
                  </div>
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

        {showPainBeforeModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pain-before-title"
            data-testid="pain-before-modal"
          >
            <div className="relative w-full max-w-md rounded-2xl bg-white border border-[#E5EAE7] shadow-2xl p-6 space-y-4">
              <button
                type="button"
                onClick={() => setShowPainBeforeModal(false)}
                aria-label="Close pain check"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#146C43]">
                  {language === 'hi' ? 'शुरू करने से पहले' : 'Before You Start'}
                </div>
                <h2 id="pain-before-title" className="text-lg font-bold text-[#111C16] mt-0.5">
                  {language === 'hi'
                    ? 'अभी आपका दर्द कितना है? (0–10)'
                    : 'How much pain are you feeling right now? (0–10)'}
                </h2>
                <p className="text-xs text-[#6B7280] mt-1">
                  {language === 'hi'
                    ? '0 = कोई दर्द नहीं, 10 = सबसे तेज़ दर्द'
                    : '0 = No pain, 10 = Worst pain'}
                </p>
              </div>

              <div className="grid grid-cols-6 gap-2">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                  const selected = (painBeforeRating ?? 0) === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPainBeforeRating(val)}
                      data-testid={`pain-before-btn-${val}`}
                      className={`py-2 rounded-lg text-sm font-bold border transition-colors ${
                        selected
                          ? val >= painStopThreshold
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-[#146C43] text-white border-[#146C43]'
                          : 'bg-[#F7F9F8] text-[#111C16] border-[#D8E0DB] hover:bg-[#E6F4EC]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>

              {(painBeforeRating ?? 0) >= painStopThreshold && (
                <Alert
                  tone="danger"
                  title="Pain Above Safe Limit"
                  description={`Your pain (${painBeforeRating}/10) is at or above your doctor's stop threshold (${painStopThreshold}/10). Please rest and talk to your doctor before exercising.`}
                />
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPainBeforeModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#D8E0DB] text-xs font-medium text-[#111C16]"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={(painBeforeRating ?? 0) >= painStopThreshold}
                  onClick={() => {
                    setShowPainBeforeModal(false);
                    launchCameraNow();
                  }}
                  data-testid="pain-before-confirm"
                  className="px-5 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {language === 'hi' ? 'अभ्यास शुरू करें' : 'Start Exercise'}
                </button>
              </div>
            </div>
          </div>
        )}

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
                  ? 'अभ्यास के बाद अभी आपका दर्द कितना है? (0–10)'
                  : 'How much pain are you feeling now after finishing? (0–10)'}
              </p>

              <div className="mt-2.5 grid grid-cols-6 gap-1.5" data-testid="pain-after-selector">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                  const selected = painAfterRating === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPainAfterRating(val)}
                      data-testid={`pain-after-btn-${val}`}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        selected
                          ? val >= painStopThreshold
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-[#146C43] text-white border-[#146C43]'
                          : 'bg-[#F7F9F8] text-[#111C16] border-[#D8E0DB] hover:bg-[#E6F4EC]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-center gap-3 text-xs font-semibold text-[#111C16]">
                <span className="px-2.5 py-1 rounded-md bg-slate-100">
                  Pain Before: {painBeforeRating ?? 0}/10
                </span>
                <span>→</span>
                <span
                  className={`px-2.5 py-1 rounded-md ${
                    (painAfterRating ?? 0) >= painStopThreshold
                      ? 'bg-red-100 text-red-700'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  Pain After: {painAfterRating !== null ? `${painAfterRating}/10` : 'Select 0–10'}
                </span>
              </div>

              <div className="mt-5 flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    persistCompletedSession(painAfterRating ?? latestPainRating ?? painBeforeRating ?? 0);
                    setShowCompletionPopup(false);
                    stopCamera();
                    navigate(APP_ROUTES.PATIENT);
                  }}
                  data-testid="pain-after-save-btn"
                  className="px-5 py-2.5 rounded-xl bg-[#146C43] hover:bg-[#115C39] text-white text-sm font-semibold shadow-sm"
                >
                  {language === 'hi' ? 'सेव करें और वापस जाएं' : "Save & Back to Today's Plan"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    persistCompletedSession(painAfterRating ?? latestPainRating ?? painBeforeRating ?? 0);
                    setShowCompletionPopup(false);
                  }}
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
