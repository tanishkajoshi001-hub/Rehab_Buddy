import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  FormStatus,
  MovementPhase,
  PatientExerciseAssignment,
  TrackingSnapshot,
} from '../../../shared/contracts';
import { backendClient } from '../../../shared/adapters/backendClient';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';
import {
  isSpeechRecognitionSupported,
  listenForSpokenReply,
  playCoachAudio,
} from '../../i18n/elevenLabsCoach';
import { ExerciseReferenceVideoCard } from '../../rehab-tracking/components/ExerciseReferenceVideoCard';

export interface ActiveExerciseScreenProps {
  mode: 'ACTIVE' | 'PAUSED' | 'TRACKING_DEGRADED' | 'GOAL_REACHED' | 'STOPPED';
  pt: PatientTranslations;
  selectedExercise: PatientExerciseAssignment;
  snapshot: TrackingSnapshot;
  stopReason: string | null;
  resumeBlockedReason: string | null;
  isMockController: boolean;
  voiceMuted: boolean;
  voiceAvailableForLanguage: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onPause: () => void;
  onResume: () => void;
  onStop: (reason: 'user_stopped' | 'safety_stop_pain') => void;
  onProceedToPostPain: () => void;
  onToggleVoiceMute: () => void;
  onReplayVoice: (guidanceText: string) => void;
  onDemoAction?: (
    action:
      | 'advance_progress'
      | 'out_of_range'
      | 'pose_not_clear'
      | 'person_lost'
      | 'tracking_restored'
      | 'goal_complete'
      | 'camera_error'
  ) => void;
}

function resolveFormBadge(formStatus: FormStatus, pt: PatientTranslations) {
  switch (formStatus) {
    case 'correct':
      return {
        label: pt.p06.formStatus.correct,
        icon: CheckCircle2,
        classes: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/70',
      };
    case 'incorrect':
    case 'needs-adjustment':
      return {
        label: pt.p06.formStatus.incorrect,
        icon: AlertTriangle,
        classes: 'bg-rose-950/80 text-rose-200 border-rose-500/70',
      };
    case 'insufficient_data':
      return {
        label: pt.p06.formStatus.insufficient_data,
        icon: AlertCircle,
        classes: 'bg-amber-950/80 text-amber-200 border-amber-500/70',
      };
    case 'neutral':
    case 'unknown':
    case 'not_evaluated':
    default:
      return {
        label: pt.p06.formStatus.not_evaluated,
        icon: RefreshCw,
        classes: 'bg-slate-900/90 text-slate-200 border-slate-700',
      };
  }
}

function resolvePhaseLabel(phase: MovementPhase, pt: PatientTranslations): string {
  switch (phase) {
    case 'outbound':
    case 'concentric':
      return pt.p06.phases.outbound;
    case 'target':
      return pt.p06.phases.target;
    case 'returning':
    case 'eccentric':
      return pt.p06.phases.returning;
    case 'holding':
    case 'hold':
      return pt.p06.phases.holding;
    case 'complete':
    case 'rep-complete':
      return pt.p06.phases.complete;
    case 'waiting':
    case 'idle':
    case 'ready':
    default:
      return pt.p06.phases.waiting;
  }
}

export const ActiveExerciseScreen: React.FC<ActiveExerciseScreenProps> = ({
  mode,
  pt,
  selectedExercise,
  snapshot,
  stopReason,
  resumeBlockedReason,
  isMockController,
  voiceMuted,
  voiceAvailableForLanguage,
  videoRef,
  canvasRef,
  onPause,
  onResume,
  onStop,
  onProceedToPostPain,
  onToggleVoiceMute,
  onReplayVoice,
  onDemoAction,
}) => {
  const exerciseCopy = pt.exercises[selectedExercise.instructionKey];
  const exerciseName = exerciseCopy?.displayName ?? selectedExercise.displayName;
  const { mode: exerciseMode, repGoal, holdSeconds } = selectedExercise.trackingDefinition;

  const formBadge = resolveFormBadge(snapshot.formStatus, pt);
  const FormIcon = formBadge.icon;
  const phaseText = resolvePhaseLabel(snapshot.phase, pt);
  const guidanceText =
    snapshot.feedbackCode && pt.p06.feedbackCodes[snapshot.feedbackCode]
      ? pt.p06.feedbackCodes[snapshot.feedbackCode]
      : pt.p06.noGuidanceYet;

  const isSessionEnded = mode === 'GOAL_REACHED' || mode === 'STOPPED';
  const canResumeFromDegraded =
    mode === 'TRACKING_DEGRADED' &&
    (snapshot.status === 'ready' || snapshot.status === 'tracking');

  const formatHoldSeconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;

  const getStopBannerText = () => {
    if (stopReason === 'safety_stop_pain') return pt.p07.stoppedBodyPain;
    if (stopReason === 'camera_lost' || stopReason === 'tracking_error') {
      return pt.p07.stoppedBodyError;
    }
    return pt.p07.stoppedBodyUser;
  };

  const [coachStatusText, setCoachStatusText] = useState<string | null>(null);
  const [listeningPain, setListeningPain] = useState<boolean>(false);
  const [painTranscript, setPainTranscript] = useState<string>('');

  const handlePlayExerciseIntro = async () => {
    try {
      const res = await backendClient.getCoachIntro({
        exerciseId: selectedExercise.exerciseId,
        language: 'en',
        withAudio: !voiceMuted,
      });
      setCoachStatusText(res.text);
      if (!voiceMuted) {
        await playCoachAudio(res.audioBase64, res.text, 'en');
      }
    } catch {
      setCoachStatusText('Could not reach AI Voice Coach.');
    }
  };

  const handleEvaluatePainTranscript = async (transcriptText: string) => {
    if (!transcriptText.trim()) return;
    try {
      const res = await backendClient.submitCoachPainCheck({
        transcript: transcriptText.trim(),
        exerciseId: selectedExercise.exerciseId,
        painStopThreshold: 7,
        language: 'en',
        withAudio: !voiceMuted,
      });
      setCoachStatusText(res.replyText);
      if (!voiceMuted) {
        await playCoachAudio(res.audioBase64, res.replyText, 'en');
      }
      if (res.shouldStop) {
        onStop('safety_stop_pain');
      }
    } catch {
      setCoachStatusText('Could not evaluate pain check-in.');
    }
  };

  const handleVoicePainCheck = async () => {
    const promptText =
      'Are you feeling any pain right now? Tell me from 0 to 10, or say how your arm feels.';
    setCoachStatusText(promptText);
    if (!voiceMuted) {
      await playCoachAudio(null, promptText, 'en');
    }
    if (!isSpeechRecognitionSupported()) {
      return;
    }
    setListeningPain(true);
    try {
      const spoken = await listenForSpokenReply('en');
      setPainTranscript(spoken);
      await handleEvaluatePainTranscript(spoken);
    } catch (err) {
      setCoachStatusText(
        err instanceof Error ? err.message : 'No speech detected. You can type your pain level below.'
      );
    } finally {
      setListeningPain(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-4" data-testid="screen-p06-active-session">
      <Card className="flex flex-col gap-5">
        {/* Header: exercise name & prescribed goal */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
              {pt.p06.stepBadge}
            </span>
            <h2 className="text-2xl font-bold text-white mt-0.5">{exerciseName}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {repGoal !== null && (
              <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-200">
                {pt.p06.goalLabelReps}: <strong className="text-brand-300">{repGoal}</strong>
              </span>
            )}
            {holdSeconds !== null && (
              <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-200">
                {pt.p06.goalLabelHold}: <strong className="text-brand-300">{holdSeconds}s</strong>
              </span>
            )}
          </div>
        </div>

        {/* Form status badge (text + icon + color) and corrective guidance */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="status"
            aria-live="polite"
            data-testid="p06-form-status"
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold ${formBadge.classes}`}
          >
            <FormIcon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
            <span>{formBadge.label}</span>
          </div>

          {snapshot.angleDeg !== null && (
            <div
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200"
              data-testid="p06-angle-readout"
            >
              <span>{pt.p06.angleLabel}:</span>
              <strong className="text-brand-300 text-sm">{Math.round(snapshot.angleDeg)}°</strong>
            </div>
          )}
        </div>

        {/* Mounted 70% camera + 30% reference exercise video side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-10 gap-4 items-stretch">
          <div className="lg:col-span-7 w-full min-w-0 relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label={pt.p05.videoAriaLabel}
              className={`absolute inset-0 w-full h-full object-cover ${
                !isMockController ? 'scale-x-[-1]' : ''
              }`}
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none z-10"
            />
            {isMockController && (
              <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/85 text-amber-200 border border-amber-700/70">
                {pt.p05.mockAdapterBadge}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 min-w-0">
            <ExerciseReferenceVideoCard
              exerciseId={selectedExercise.exerciseId}
              exerciseName={exerciseName}
              demoAssetPath={selectedExercise.demoAssetPath}
              repGoal={repGoal}
              holdSeconds={holdSeconds}
            />
          </div>
        </div>

        {/* Live controller counters & AI voice coaching */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-12 flex flex-col justify-between gap-4">
            {/* Live metrics sourced strictly from controller snapshot */}
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4">
                <span className="block text-xs uppercase tracking-wider text-slate-400">
                  {exerciseMode === 'hold'
                    ? pt.p06.holdElapsedLabel
                    : pt.p06.repsCompletedLabel}
                </span>
                {exerciseMode === 'hold' ? (
                  <p className="text-3xl font-bold text-brand-300 mt-1" data-testid="p06-hold-counter">
                    {formatHoldSeconds(snapshot.holdElapsedMs)}
                    {snapshot.holdGoalMs !== null && (
                      <span className="text-base text-slate-400 font-medium">
                        {' '}
                        / {formatHoldSeconds(snapshot.holdGoalMs)}
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="text-3xl font-bold text-brand-300 mt-1" data-testid="p06-rep-counter">
                    {snapshot.repCount}
                    {snapshot.repGoal !== null && (
                      <span className="text-base text-slate-400 font-medium">
                        {' '}
                        / {snapshot.repGoal}
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4">
                <span className="block text-xs uppercase tracking-wider text-slate-400">
                  {pt.p06.phaseLabel}
                </span>
                <p className="text-base font-semibold text-white mt-1" data-testid="p06-phase">
                  {phaseText}
                </p>
              </div>
            </div>

            {/* Short corrective guidance mapped from feedbackCode + voice controls (Images 5 & 6) */}
            <div
              role="status"
              aria-live="polite"
              className={`rounded-2xl border p-4 space-y-3 ${
                snapshot.formStatus === 'incorrect' || snapshot.formStatus === 'needs-adjustment'
                  ? 'bg-[#FDECEC] border-[#F8B4B4] text-[#B91C1C]'
                  : 'bg-[#E6F4EC] border-[#C6E6D2] text-[#146C43]'
              }`}
              data-testid="p06-guidance"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                  {pt.p06.guidanceLabel}
                </span>
                <p className="text-base font-bold leading-snug">{guidanceText}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={onToggleVoiceMute}
                  aria-pressed={voiceMuted}
                  data-testid="p06-voice-mute-toggle"
                >
                  {voiceMuted ? (
                    <VolumeX className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#146C43]" aria-hidden="true" />
                  )}
                  <span>
                    {voiceMuted ? pt.p06.voiceUnmuteButton : pt.p06.voiceMuteButton}
                  </span>
                </Button>

                <Button
                  size="sm"
                  variant="ghost"
                  disabled={voiceMuted || !voiceAvailableForLanguage}
                  onClick={() => onReplayVoice(guidanceText)}
                  data-testid="p06-voice-replay"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span>{pt.p06.voiceReplayButton}</span>
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handlePlayExerciseIntro()}
                  data-testid="p06-coach-intro-btn"
                >
                  <Volume2 className="w-4 h-4 text-[#146C43]" aria-hidden="true" />
                  <span>How to do it (AI)</span>
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  disabled={listeningPain}
                  onClick={() => void handleVoicePainCheck()}
                  data-testid="p06-coach-pain-btn"
                >
                  <Mic className="w-4 h-4 text-[#146C43]" aria-hidden="true" />
                  <span>{listeningPain ? 'Listening...' : 'Pain Check (Voice)'}</span>
                </Button>
              </div>

              {coachStatusText && (
                <div className="rounded-lg bg-white/90 border border-[#D8E0DB] p-2.5 text-xs text-[#111C16] space-y-2">
                  <p>{coachStatusText}</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={painTranscript}
                      onChange={(e) => setPainTranscript(e.target.value)}
                      placeholder="Type pain (e.g. 3/10 or sharp pain)"
                      className="flex-1 px-2.5 py-1 rounded border border-[#D8E0DB] bg-white text-xs text-[#111C16]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleEvaluatePainTranscript(painTranscript)}
                      className="px-2.5 py-1 rounded bg-[#146C43] text-white text-xs font-semibold"
                    >
                      Send
                    </button>
                  </div>
                </div>
              )}

              {!voiceAvailableForLanguage ? (
                <p className="text-xs text-amber-800" data-testid="p06-voice-unavailable">
                  {pt.p06.voiceUnavailableNote}
                </p>
              ) : voiceMuted ? (
                <p className="text-xs text-[#4B5563]" data-testid="p06-voice-muted">
                  {pt.p06.voiceMutedNote}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* P07 State Banners */}
        {mode === 'PAUSED' && (
          <Alert
            tone="warning"
            title={pt.p07.pausedTitle}
            description={`${pt.p07.pausedBody} (${pt.p07.preservedCountsLabel}: ${snapshot.repCount} / ${formatHoldSeconds(snapshot.holdElapsedMs)})`}
          />
        )}

        {mode === 'TRACKING_DEGRADED' && (
          <Alert
            tone="warning"
            title={pt.p07.degradedTitle}
            description={`${pt.p07.degradedBody} (${pt.p07.preservedCountsLabel}: ${snapshot.repCount} / ${formatHoldSeconds(snapshot.holdElapsedMs)})`}
          />
        )}

        {resumeBlockedReason && (
          <Alert
            tone="danger"
            title={pt.p07.resumeBlockedPainTitle}
            description={pt.p07.resumeBlockedPainBody}
          />
        )}

        {mode === 'GOAL_REACHED' && (
          <div data-testid="p07-goal-reached">
            <Alert
              tone="success"
              title={pt.p07.goalReachedTitle}
              description={pt.p07.goalReachedBody}
            />
          </div>
        )}

        {mode === 'STOPPED' && (
          <div data-testid="p07-stopped">
            <Alert
              tone={stopReason === 'safety_stop_pain' ? 'danger' : 'warning'}
              title={pt.p07.stoppedTitle}
              description={getStopBannerText()}
            />
          </div>
        )}

        {/* Sticky/always-reachable P07 safety & session controls */}
        {!isSessionEnded ? (
          <div
            className="sticky bottom-2 z-30 sm:static bg-slate-950/95 sm:bg-transparent border border-slate-700 sm:border-0 rounded-2xl sm:rounded-none shadow-xl sm:shadow-none p-3 sm:p-0 backdrop-blur-md"
            data-testid="p07-controls-bar"
          >
            <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {mode === 'ACTIVE' ? (
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={onPause}
                    data-testid="p07-pause-button"
                  >
                    <Pause className="w-5 h-5" aria-hidden="true" />
                    <span>{pt.p07.pauseButton}</span>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    disabled={mode === 'TRACKING_DEGRADED' && !canResumeFromDegraded}
                    onClick={onResume}
                    data-testid="p07-resume-button"
                  >
                    <Play className="w-5 h-5" aria-hidden="true" />
                    <span>{pt.p07.resumeButton}</span>
                  </Button>
                )}

                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => onStop('safety_stop_pain')}
                  data-testid="p07-pain-stop-button"
                >
                  <ShieldAlert className="w-5 h-5 text-rose-400" aria-hidden="true" />
                  <span>{pt.p07.painStopButton}</span>
                </Button>
              </div>

              <Button
                variant="danger"
                size="lg"
                onClick={() => onStop('user_stopped')}
                data-testid="p07-stop-button"
              >
                <Square className="w-5 h-5" aria-hidden="true" />
                <span>{pt.p07.stopButton}</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button
              size="lg"
              onClick={onProceedToPostPain}
              data-testid="p07-proceed-post-pain"
            >
              <span>{pt.p07.proceedToPostPainButton}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </Card>

      {isMockController && !isSessionEnded && onDemoAction && (
        <Card className="border-amber-800/60 bg-amber-950/20 space-y-3" data-testid="p06-demo-controls">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
            {pt.p06.demoSessionControlsTitle}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoAction('advance_progress')}
              data-testid="p06-demo-advance"
            >
              {exerciseMode === 'hold' ? pt.p06.demoEmitHoldStep : pt.p06.demoEmitRepStep}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoAction('out_of_range')}
              data-testid="p06-demo-out-of-range"
            >
              {pt.p06.demoEmitOutOfRange}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoAction('pose_not_clear')}
              data-testid="p06-demo-pose-not-clear"
            >
              {pt.p06.demoEmitPoseNotClear}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoAction('person_lost')}
              data-testid="p06-demo-person-lost"
            >
              {pt.p06.demoEmitPersonLost}
            </Button>
            {mode === 'TRACKING_DEGRADED' && (
              <Button
                size="sm"
                onClick={() => onDemoAction('tracking_restored')}
                data-testid="p06-demo-tracking-restored"
              >
                {pt.p05.demoSimulateReady}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => onDemoAction('goal_complete')}
              data-testid="p06-demo-goal-complete"
            >
              {pt.p06.demoEmitGoalComplete}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => onDemoAction('camera_error')}
              data-testid="p06-demo-camera-error"
            >
              {pt.p06.demoEmitCameraError}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};
