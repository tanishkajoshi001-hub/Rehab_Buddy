import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { PatientExerciseAssignment, PatientPlan } from '../../../shared/contracts';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';
import { PAIN_RATING_MAX, PAIN_RATING_MIN } from '../safety/painSafety';

export interface PostSessionPainScreenProps {
  pt: PatientTranslations;
  plan: PatientPlan;
  selectedExercise: PatientExerciseAssignment;
  stopReason: string | null;
  errorCode: string | null;
  onSubmitPostPain: (painRating: number) => void;
}

const PAIN_VALUES = Array.from(
  { length: PAIN_RATING_MAX - PAIN_RATING_MIN + 1 },
  (_, index) => PAIN_RATING_MIN + index
);

export const PostSessionPainScreen: React.FC<PostSessionPainScreenProps> = ({
  pt,
  plan,
  selectedExercise,
  stopReason,
  errorCode,
  onSubmitPostPain,
}) => {
  const [selectedPain, setSelectedPain] = useState<number | null>(null);
  const [showMissingError, setShowMissingError] = useState<boolean>(false);

  const exerciseCopy = pt.exercises[selectedExercise.instructionKey];
  const exerciseName = exerciseCopy?.displayName ?? selectedExercise.displayName;
  const stoppedEarly = stopReason !== null && stopReason !== 'completed';

  const handleSubmit = () => {
    if (selectedPain === null) {
      setShowMissingError(true);
      return;
    }
    setShowMissingError(false);
    onSubmitPostPain(selectedPain);
  };

  return (
    <Card className="flex flex-col gap-6" data-testid="screen-p08-post-pain">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
          {pt.p08.stepBadge}
        </span>
        <p className="text-xs text-slate-400">
          {pt.p04.selectedExerciseLabel}:{' '}
          <strong className="text-slate-200">{exerciseName}</strong>
        </p>
        <h2 className="text-2xl font-bold text-white">{pt.p08.heading}</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{pt.p08.subheading}</p>
      </div>

      {stoppedEarly && (
        <Alert tone="info" title={pt.p08.earlyStopNote} />
      )}

      <fieldset className="space-y-4">
        <legend className="sr-only">{pt.p08.scaleLegend}</legend>

        <div className="flex items-center justify-between text-xs font-medium text-slate-300 px-1">
          <span>{pt.p04.lowPainEndpoint}</span>
          <span className="hidden sm:inline text-slate-400">{pt.p04.moderatePainLabel}</span>
          <span>{pt.p04.highPainEndpoint}</span>
        </div>

        <div
          role="radiogroup"
          aria-label={pt.p08.scaleLegend}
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
                  setShowMissingError(false);
                }}
                data-testid={`post-pain-value-${value}`}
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
              {pt.p08.selectedPainLabel}:{' '}
              <strong className="text-brand-300 font-bold">{selectedPain} / 10</strong>
            </>
          ) : (
            pt.p08.noSelectionLabel
          )}
        </span>
        <span className="text-xs text-slate-400">
          {pt.p04.demoThresholdNotePrefix} {plan.painStopThreshold}{' '}
          {pt.p04.demoThresholdNoteSuffix}
        </span>
      </div>

      {(showMissingError || errorCode === 'INVALID_PAIN_RATING') && (
        <Alert tone="warning" title={pt.p08.selectionRequiredError} />
      )}

      <div className="flex justify-end">
        <Button
          size="lg"
          onClick={handleSubmit}
          data-testid="p08-submit-pain"
        >
          <span>{pt.p08.submitSummaryButton}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
};
