import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldAlert } from 'lucide-react';
import type { PatientExerciseAssignment, PatientPlan } from '../../../shared/contracts';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';
import { PAIN_RATING_MAX, PAIN_RATING_MIN } from '../safety/painSafety';

export interface PreSessionPainScreenProps {
  mode: 'PRE_CHECK' | 'SAFETY_BLOCKED';
  pt: PatientTranslations;
  plan: PatientPlan;
  selectedExercise: PatientExerciseAssignment;
  errorCode: string | null;
  onSubmitPrePain: (painRating: number) => void;
  onBackToPlan: () => void;
}

const PAIN_VALUES = Array.from(
  { length: PAIN_RATING_MAX - PAIN_RATING_MIN + 1 },
  (_, index) => PAIN_RATING_MIN + index
);

export const PreSessionPainScreen: React.FC<PreSessionPainScreenProps> = ({
  mode,
  pt,
  plan,
  selectedExercise,
  errorCode,
  onSubmitPrePain,
  onBackToPlan,
}) => {
  const [selectedPain, setSelectedPain] = useState<number | null>(null);
  const [showMissingSelectionError, setShowMissingSelectionError] = useState<boolean>(false);

  const exerciseCopy = pt.exercises[selectedExercise.instructionKey];
  const exerciseName = exerciseCopy?.displayName ?? selectedExercise.displayName;

  if (mode === 'SAFETY_BLOCKED') {
    const reasonText =
      errorCode === 'MISSING_OR_INVALID_THRESHOLD'
        ? pt.p04.safetyBlockedReasonInvalidConfig
        : pt.p04.safetyBlockedReasonThreshold;

    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p04-safety-blocked">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-rose-950 border border-rose-700 text-rose-300 flex items-center justify-center flex-shrink-0">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-300">
              {pt.p04.selectedExerciseLabel}: {exerciseName}
            </span>
            <h2 className="text-2xl font-bold text-white">{pt.p04.safetyBlockedTitle}</h2>
          </div>
        </div>

        <Alert tone="danger" title={reasonText} description={pt.p04.safetyBlockedGuidance} />

        <div>
          <Button
            variant="secondary"
            size="lg"
            onClick={onBackToPlan}
            data-testid="p04-safety-back-to-plan"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p04.backToPlanButton}</span>
          </Button>
        </div>
      </Card>
    );
  }

  const handleSubmit = () => {
    if (selectedPain === null) {
      setShowMissingSelectionError(true);
      return;
    }
    setShowMissingSelectionError(false);
    onSubmitPrePain(selectedPain);
  };

  return (
    <Card className="flex flex-col gap-6" data-testid="screen-p04-pre-pain">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
          {pt.p04.stepBadge}
        </span>
        <p className="text-xs text-slate-400">
          {pt.p04.selectedExerciseLabel}:{' '}
          <strong className="text-slate-200">{exerciseName}</strong>
        </p>
        <h2 className="text-2xl font-bold text-white">{pt.p04.heading}</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{pt.p04.subheading}</p>
      </div>

      <fieldset className="space-y-4">
        <legend className="sr-only">{pt.p04.scaleLegend}</legend>

        <div className="flex items-center justify-between text-xs font-medium text-slate-300 px-1">
          <span>{pt.p04.lowPainEndpoint}</span>
          <span className="hidden sm:inline text-slate-400">{pt.p04.moderatePainLabel}</span>
          <span>{pt.p04.highPainEndpoint}</span>
        </div>

        <div
          role="radiogroup"
          aria-label={pt.p04.scaleLegend}
          className="grid grid-cols-6 sm:grid-cols-11 gap-2"
        >
          {PAIN_VALUES.map((value) => {
            const isSelected = selectedPain === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${value} / 10`}
                onClick={() => {
                  setSelectedPain(value);
                  setShowMissingSelectionError(false);
                }}
                data-testid={`pre-pain-value-${value}`}
                className={`min-h-[52px] rounded-xl border text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                  isSelected
                    ? 'bg-brand-500 border-brand-300 text-slate-950 shadow-sm'
                    : 'bg-slate-950/70 border-slate-700 text-slate-100 hover:border-slate-500'
                }`}
              >
                {value}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div
        role="status"
        aria-live="polite"
        className="rounded-xl bg-slate-950/60 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
      >
        <span className="text-slate-300">
          {selectedPain !== null ? (
            <>
              {pt.p04.selectedPainLabel}:{' '}
              <strong className="text-brand-300 font-bold">{selectedPain} / 10</strong>
            </>
          ) : (
            pt.p04.noSelectionLabel
          )}
        </span>
        <span className="text-xs text-slate-400">
          {pt.p04.demoThresholdNotePrefix}{' '}
          {Number.isFinite(plan.painStopThreshold)
            ? plan.painStopThreshold
            : pt.common.notAvailable}{' '}
          {pt.p04.demoThresholdNoteSuffix}
        </span>
      </div>

      {(showMissingSelectionError ||
        errorCode === 'PAIN_RATING_REQUIRED' ||
        errorCode === 'INVALID_PAIN_RATING') && (
        <Alert tone="warning" title={pt.p04.selectionRequiredError} />
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button
          variant="secondary"
          size="md"
          onClick={onBackToPlan}
          data-testid="p04-back-to-plan"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{pt.p04.backToPlanButton}</span>
        </Button>

        <Button
          size="lg"
          onClick={handleSubmit}
          data-testid="p04-submit-pain"
        >
          <span>{pt.common.continueButton}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
};
