import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {
  PatientExerciseAssignment,
  PatientSessionRecord,
  SupportedLanguage,
  TrackingSessionResult,
} from '../../../shared/contracts';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';
import type { SessionSaveStatus } from '../workflow/patientWorkflow';

export interface SessionSummaryScreenProps {
  pt: PatientTranslations;
  language: SupportedLanguage;
  selectedExercise: PatientExerciseAssignment | null;
  sessionRecord: PatientSessionRecord | null;
  trackingResult: TrackingSessionResult | null;
  prePainRating: number | null;
  postPainRating: number | null;
  painAlert: boolean;
  stopReason: string | null;
  derivedDataConsentGranted: boolean | null;
  saveStatus: SessionSaveStatus;
  onRetrySave: () => void;
  onViewProgress: () => void;
  onBackToPlan: () => void;
}

function formatDateTime(iso: string | null | undefined, language: SupportedLanguage, fallback: string): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export const SessionSummaryScreen: React.FC<SessionSummaryScreenProps> = ({
  pt,
  language,
  selectedExercise,
  sessionRecord,
  trackingResult,
  prePainRating,
  postPainRating,
  painAlert,
  stopReason,
  derivedDataConsentGranted,
  saveStatus,
  onRetrySave,
  onViewProgress,
  onBackToPlan,
}) => {
  const effectiveStopReason = sessionRecord?.stopReason ?? stopReason ?? 'user_stopped';
  const repsCompleted = sessionRecord?.repsCompleted ?? trackingResult?.repCount ?? 0;
  const repGoal =
    sessionRecord?.repGoal ?? selectedExercise?.trackingDefinition.repGoal ?? null;
  const holdCompletedMs =
    sessionRecord?.holdCompletedMs ?? trackingResult?.holdCompletedMs ?? 0;
  const holdGoalMs =
    sessionRecord?.holdGoalMs ??
    (selectedExercise?.trackingDefinition.holdSeconds !== null &&
    selectedExercise?.trackingDefinition.holdSeconds !== undefined
      ? selectedExercise.trackingDefinition.holdSeconds * 1000
      : null);
  const accuracyPercent =
    sessionRecord?.accuracyPercent ?? trackingResult?.accuracyPercent ?? null;
  const painBefore = sessionRecord?.painBefore ?? prePainRating;
  const painAfter = sessionRecord?.painAfter ?? postPainRating;

  const exerciseKey = selectedExercise?.instructionKey ?? sessionRecord?.exerciseId ?? '';
  const exerciseName =
    pt.exercises[exerciseKey]?.displayName ??
    selectedExercise?.displayName ??
    sessionRecord?.exerciseId ??
    pt.common.notAvailable;

  const resolveOutcome = () => {
    if (effectiveStopReason === 'safety_stop_pain') {
      return {
        label: pt.p09.outcomes.safety_stopped,
        icon: ShieldAlert,
        classes: 'bg-rose-950/80 text-rose-200 border-rose-500/70',
      };
    }
    if (effectiveStopReason === 'tracking_error' || effectiveStopReason === 'camera_lost') {
      return {
        label: pt.p09.outcomes.error_stopped,
        icon: AlertCircle,
        classes: 'bg-amber-950/80 text-amber-200 border-amber-500/70',
      };
    }
    if (effectiveStopReason === 'completed') {
      return {
        label: pt.p09.outcomes.completed,
        icon: CheckCircle2,
        classes: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/70',
      };
    }
    if (repsCompleted > 0 || holdCompletedMs > 0) {
      return {
        label: pt.p09.outcomes.partial,
        icon: AlertTriangle,
        classes: 'bg-amber-950/80 text-amber-200 border-amber-500/70',
      };
    }
    return {
      label: pt.p09.outcomes.user_stopped,
      icon: AlertTriangle,
      classes: 'bg-slate-900 text-slate-200 border-slate-700',
    };
  };

  const outcome = resolveOutcome();
  const OutcomeIcon = outcome.icon;
  const stopReasonText =
    pt.p09.stopReasons[effectiveStopReason] ?? effectiveStopReason;

  return (
    <Card className="flex flex-col gap-6" data-testid="screen-p09-summary">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
            {pt.p09.stepBadge}
          </span>
          <h2 className="text-2xl font-bold text-white mt-0.5">{pt.p09.heading}</h2>
        </div>

        <span
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border ${outcome.classes}`}
          data-testid="p09-outcome-badge"
        >
          <OutcomeIcon className="w-4 h-4" aria-hidden="true" />
          <span>{outcome.label}</span>
        </span>
      </div>

      {painAlert && (
        <div data-testid="p09-pain-alert">
          <Alert
            tone="danger"
            title={pt.p09.painAlertTitle}
            description={pt.p09.painAlertBody}
          />
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.exerciseLabel}</span>
          <span className="block text-base font-semibold text-white mt-1">{exerciseName}</span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.dateTimeLabel}</span>
          <span className="block text-base font-semibold text-white mt-1">
            {formatDateTime(sessionRecord?.endedAt ?? trackingResult?.endedAt, language, pt.common.notAvailable)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.repsLabel}</span>
          <span className="block text-xl font-bold text-brand-300 mt-1" data-testid="p09-reps">
            {repsCompleted}
            {repGoal !== null ? ` / ${repGoal}` : ''}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.holdTimeLabel}</span>
          <span className="block text-xl font-bold text-brand-300 mt-1" data-testid="p09-hold">
            {(holdCompletedMs / 1000).toFixed(1)}s
            {holdGoalMs !== null ? ` / ${(holdGoalMs / 1000).toFixed(1)}s` : ''}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.accuracyLabel}</span>
          <span className="block text-xl font-bold text-white mt-1" data-testid="p09-accuracy">
            {accuracyPercent !== null ? `${accuracyPercent}%` : pt.common.notAvailable}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.durationLabel}</span>
          <span className="block text-xl font-bold text-white mt-1">
            {sessionRecord
              ? `${sessionRecord.durationSeconds} ${pt.p09.secondsUnit}`
              : pt.common.notAvailable}
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">
            {pt.p09.painBeforeLabel} → {pt.p09.painAfterLabel}
          </span>
          <span className="block text-xl font-bold text-white mt-1" data-testid="p09-pain">
            {painBefore ?? '-'} / 10 → {painAfter ?? '-'} / 10
          </span>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
          <span className="block text-xs text-slate-400">{pt.p09.stopReasonLabel}</span>
          <span className="block text-base font-semibold text-white mt-1" data-testid="p09-stop-reason">
            {stopReasonText}
          </span>
        </div>
      </div>

      {/* Consent / Save status feedback */}
      {derivedDataConsentGranted === false || saveStatus === 'skipped_no_consent' ? (
        <div data-testid="p09-consent-declined">
          <Alert
            tone="info"
            title={pt.p09.consentDeclinedTitle}
            description={pt.p09.consentDeclinedBody}
          />
        </div>
      ) : saveStatus === 'saving' ? (
        <Alert tone="info" title={pt.p09.saveStatusSaving} />
      ) : saveStatus === 'saved' ? (
        <div data-testid="p09-save-success">
          <Alert tone="success" title={pt.p09.saveStatusSaved} />
        </div>
      ) : saveStatus === 'error' ? (
        <div className="space-y-3" data-testid="p09-save-error">
          <Alert
            tone="danger"
            title={pt.p09.saveStatusErrorTitle}
            description={pt.p09.saveStatusErrorBody}
          />
          <Button
            variant="secondary"
            size="md"
            onClick={onRetrySave}
            data-testid="p09-retry-save"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p09.retrySaveButton}</span>
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button
          variant="secondary"
          size="lg"
          onClick={onBackToPlan}
          data-testid="p09-back-to-plan"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{pt.p09.backToPlanCta}</span>
        </Button>

        <Button
          size="lg"
          onClick={onViewProgress}
          data-testid="p09-view-progress"
        >
          <BarChart3 className="w-4 h-4" aria-hidden="true" />
          <span>{pt.p09.viewProgressCta}</span>
        </Button>
      </div>
    </Card>
  );
};
