import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  RefreshCw,
  Ruler,
  Smartphone,
  Square,
  SunMedium,
  Users,
} from 'lucide-react';
import type { PatientExerciseAssignment, TrackingSnapshot } from '../../../shared/contracts';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';

export interface CameraSetupScreenProps {
  mode: 'CAMERA_SETUP' | 'READY' | 'SETUP_ERROR';
  pt: PatientTranslations;
  selectedExercise: PatientExerciseAssignment;
  snapshot: TrackingSnapshot;
  setupStarted: boolean;
  isMockController: boolean;
  errorCode: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onStartCameraSetup: () => void;
  onStartExercise: () => void;
  onRetrySetup: () => void;
  onStopSetup: () => void;
  onBackToPlan: () => void;
  canSwitchTrackingMode?: boolean;
  onSwitchTrackingMode?: () => void;
  onDemoSimulate?: (scenario: 'no_person' | 'low_confidence' | 'ready' | 'error') => void;
}

export const CameraSetupScreen: React.FC<CameraSetupScreenProps> = ({
  mode,
  pt,
  selectedExercise,
  snapshot,
  setupStarted,
  isMockController,
  errorCode,
  videoRef,
  canvasRef,
  onStartCameraSetup,
  onStartExercise,
  onRetrySetup,
  onStopSetup,
  onBackToPlan,
  canSwitchTrackingMode = false,
  onSwitchTrackingMode,
  onDemoSimulate,
}) => {
  const exerciseCopy = pt.exercises[selectedExercise.instructionKey];
  const exerciseName = exerciseCopy?.displayName ?? selectedExercise.displayName;
  const isTrackingReady =
    mode === 'READY' &&
    (snapshot.status === 'ready' || snapshot.status === 'tracking');

  const getStatusBanner = () => {
    if (mode === 'SETUP_ERROR' || snapshot.status === 'error') {
      return {
        tone: 'danger' as const,
        title: pt.p05.statusErrorTitle,
        description: `${pt.p05.statusErrorRecovery}${
          errorCode || snapshot.errorCode ? ` (${errorCode ?? snapshot.errorCode})` : ''
        }`,
      };
    }
    if (!setupStarted || snapshot.status === 'idle') {
      return {
        tone: 'info' as const,
        title: pt.p05.statusIdle,
        description: undefined,
      };
    }
    if (snapshot.status === 'initializing') {
      return {
        tone: 'info' as const,
        title: pt.p05.statusInitializing,
        description: undefined,
      };
    }
    if (snapshot.status === 'no_person') {
      return {
        tone: 'warning' as const,
        title: pt.p05.statusNoPerson,
        description: undefined,
      };
    }
    if (
      snapshot.status === 'low_confidence' ||
      snapshot.formStatus === 'insufficient_data'
    ) {
      const missingText =
        snapshot.missingLandmarks.length > 0
          ? `${pt.p05.missingLandmarksLabel}: ${snapshot.missingLandmarks.join(', ')}`
          : undefined;
      return {
        tone: 'warning' as const,
        title: pt.p05.statusLowConfidence,
        description: missingText,
      };
    }
    if (isTrackingReady) {
      return {
        tone: 'success' as const,
        title: pt.p05.statusReady,
        description: undefined,
      };
    }
    return {
      tone: 'info' as const,
      title: pt.p05.statusInitializing,
      description: undefined,
    };
  };

  const statusBanner = getStatusBanner();

  const guidanceItems = [
    {
      icon: Ruler,
      title: pt.p05.checklistDistanceTitle,
      desc: pt.p05.checklistDistanceDesc,
    },
    {
      icon: SunMedium,
      title: pt.p05.checklistLightingTitle,
      desc: pt.p05.checklistLightingDesc,
    },
    {
      icon: Smartphone,
      title: pt.p05.checklistStabilityTitle,
      desc: pt.p05.checklistStabilityDesc,
    },
  ];

  return (
    <div className="flex flex-col gap-5" data-testid="screen-p05-camera-setup">
      <Card className="flex flex-col gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
              {pt.p05.stepBadge}
            </span>
            {isMockController ? (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-950/70 text-amber-200 border border-amber-700/70">
                {pt.p05.mockAdapterBadge}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/70 text-emerald-200 border border-emerald-700/70">
                {pt.p05.liveCameraBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">{exerciseName}</p>
          <h2 className="text-2xl font-bold text-white">{pt.p05.heading}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{pt.p05.subheading}</p>
        </div>

        {/* Mounted tracking video + overlay surface owned by controller */}
        <div className="relative w-full aspect-[4/3] sm:aspect-[16/9] max-h-[380px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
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
          {(!setupStarted || isMockController || mode === 'SETUP_ERROR') && (
            <div className="relative z-20 flex flex-col items-center gap-3 p-6 text-center max-w-md">
              <div className="w-14 h-14 rounded-2xl bg-slate-900/90 border border-slate-700 flex items-center justify-center text-brand-400">
                {mode === 'SETUP_ERROR' || snapshot.status === 'error' ? (
                  <AlertCircle className="w-7 h-7 text-rose-400" aria-hidden="true" />
                ) : isTrackingReady ? (
                  <CheckCircle2 className="w-7 h-7 text-emerald-400" aria-hidden="true" />
                ) : snapshot.status === 'initializing' ? (
                  <RefreshCw className="w-7 h-7 text-brand-400 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="w-7 h-7" aria-hidden="true" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-100" data-testid="p05-surface-status">
                {statusBanner.title}
              </p>
            </div>
          )}
        </div>

        <Alert
          tone={statusBanner.tone}
          title={statusBanner.title}
          description={statusBanner.description}
        />

        {/* Positioning checklist */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {guidanceItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 flex items-start gap-3"
              >
                <Icon className="w-5 h-5 text-brand-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{item.title}</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 flex items-start gap-3">
          <Users className="w-5 h-5 text-brand-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-slate-100">{pt.p05.caregiverNoteTitle}</p>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {pt.p05.caregiverNoteBody}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              size="md"
              onClick={onBackToPlan}
              data-testid="p05-back-to-plan"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{pt.p05.backToPlanButton}</span>
            </Button>

            {setupStarted && (
              <Button
                variant="danger"
                size="md"
                onClick={onStopSetup}
                data-testid="p05-stop-setup"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>{pt.p05.stopSetupButton}</span>
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canSwitchTrackingMode && onSwitchTrackingMode && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onSwitchTrackingMode}
                data-testid="p05-switch-tracking-mode"
              >
                {isMockController
                  ? pt.p05.useLiveCameraButton
                  : pt.p05.useDemoSimulatorButton}
              </Button>
            )}
            {mode === 'SETUP_ERROR' ? (
              <Button
                size="lg"
                onClick={onRetrySetup}
                data-testid="p05-retry-setup"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{pt.p05.retrySetupButton}</span>
              </Button>
            ) : !setupStarted ? (
              <Button
                size="lg"
                onClick={onStartCameraSetup}
                data-testid="p05-start-camera-setup"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{pt.p05.startCameraSetupButton}</span>
              </Button>
            ) : (
              <Button
                size="lg"
                disabled={!isTrackingReady}
                onClick={onStartExercise}
                data-testid="p05-begin-exercise"
              >
                <span>{pt.p05.startExerciseButton}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </Card>

      {isMockController && setupStarted && onDemoSimulate && (
        <Card className="border-amber-800/60 bg-amber-950/20 space-y-3" data-testid="p05-demo-controls">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
            {pt.p05.demoSetupControlsTitle}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoSimulate('no_person')}
              data-testid="p05-demo-no-person"
            >
              {pt.p05.demoSimulateNoPerson}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoSimulate('low_confidence')}
              data-testid="p05-demo-low-confidence"
            >
              {pt.p05.demoSimulateLowConfidence}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDemoSimulate('ready')}
              data-testid="p05-demo-ready"
            >
              {pt.p05.demoSimulateReady}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => onDemoSimulate('error')}
              data-testid="p05-demo-error"
            >
              {pt.p05.demoSimulateError}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};
