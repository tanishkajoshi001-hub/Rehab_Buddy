import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, ClipboardList, Lock } from 'lucide-react';
import type { PatientExerciseAssignment, PatientPlan } from '../../../shared/contracts';
import { Alert, Button, Card, Loading } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';

export interface AssignedPlanScreenProps {
  pt: PatientTranslations;
  loading: boolean;
  state: 'PLAN' | 'EMPTY_PLAN' | 'LOAD_ERROR';
  plan: PatientPlan | null;
  onRetryLoad: () => void;
  onSelectExercise: (exerciseId: string) => void;
  onViewProgress?: () => void;
}

interface ExerciseCardProps {
  assignment: PatientExerciseAssignment;
  pt: PatientTranslations;
  onSelectExercise: (exerciseId: string) => void;
}

const ExercisePlanCard: React.FC<ExerciseCardProps> = ({
  assignment,
  pt,
  onSelectExercise,
}) => {
  const [assetError, setAssetError] = useState<boolean>(false);
  const copy = pt.exercises[assignment.instructionKey];
  const displayName = copy?.displayName ?? assignment.displayName;
  const shortDescription = copy?.shortDescription ?? assignment.shortDescription;
  const steps = copy?.steps ?? [];
  const visualAlt = copy?.visualAlt ?? displayName;

  const { repGoal, holdSeconds, clinicianReviewStatus } = assignment.trackingDefinition;
  const isUnvalidated =
    assignment.clinicianReviewStatus === 'demo_unvalidated' ||
    clinicianReviewStatus === 'demo_unvalidated';

  const hasValidAssetPath = Boolean(assignment.demoAssetPath) && !assetError;

  return (
    <Card
      className="flex flex-col justify-between gap-5"
      data-testid={`exercise-card-${assignment.exerciseId}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">
            {pt.p03.bodyRegionLabel}:{' '}
            <strong className="text-slate-200">{pt.p03.upperLimbLabel}</strong>
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              isUnvalidated
                ? 'bg-amber-950/60 text-amber-200 border-amber-700/70'
                : 'bg-emerald-950/60 text-emerald-200 border-emerald-700/70'
            }`}
          >
            {isUnvalidated ? (
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {isUnvalidated ? pt.common.unvalidatedBadge : pt.common.reviewedBadge}
            </span>
          </span>
        </div>

        <div>
          <h3 className="text-xl font-bold text-white">{displayName}</h3>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{shortDescription}</p>
        </div>

        {/* Demo visual or explicit error fallback (PRD Screen P03) */}
        <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950/80">
          {hasValidAssetPath ? (
            <img
              src={assignment.demoAssetPath ?? ''}
              alt={visualAlt}
              onError={() => setAssetError(true)}
              className="w-full h-44 object-contain bg-slate-950"
            />
          ) : (
            <div className="p-4" data-testid={`missing-asset-${assignment.exerciseId}`}>
              <Alert
                tone="danger"
                title={pt.p03.missingVisualTitle}
                description={pt.p03.missingVisualBody}
              />
            </div>
          )}
        </div>

        {/* Target metrics (only shown when defined in the plan) */}
        <div className="flex flex-wrap gap-3">
          {repGoal !== null && (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 px-3.5 py-2">
              <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                {pt.p03.repGoalLabel}
              </span>
              <span className="text-lg font-bold text-brand-300">{repGoal}</span>
            </div>
          )}
          {holdSeconds !== null && (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 px-3.5 py-2">
              <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                {pt.p03.holdGoalLabel}
              </span>
              <span className="text-lg font-bold text-brand-300">{holdSeconds}s</span>
            </div>
          )}
        </div>

        {steps.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {pt.p03.instructionsHeading}
            </h4>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-200">
              {steps.map((step) => (
                <li key={step} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <Button
        size="lg"
        fullWidth
        onClick={() => onSelectExercise(assignment.exerciseId)}
        data-testid={`select-exercise-${assignment.exerciseId}`}
      >
        <span>{pt.p03.selectExerciseCta}</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Button>
    </Card>
  );
};

export const AssignedPlanScreen: React.FC<AssignedPlanScreenProps> = ({
  pt,
  loading,
  state,
  plan,
  onRetryLoad,
  onSelectExercise,
  onViewProgress,
}) => {
  if (loading) {
    return (
      <Card data-testid="screen-p03-loading">
        <Loading label={pt.p03.loadingLabel} />
      </Card>
    );
  }

  if (state === 'EMPTY_PLAN') {
    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p03-empty">
        <Alert tone="warning" title={pt.p03.emptyTitle} description={pt.p03.emptyBody} />
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onRetryLoad} data-testid="p03-retry-empty">
            {pt.common.retryButton}
          </Button>
          {onViewProgress && (
            <Button variant="ghost" onClick={onViewProgress} data-testid="p03-empty-view-progress">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>{pt.common.viewProgressButton}</span>
            </Button>
          )}
        </div>
      </Card>
    );
  }

  if (state === 'LOAD_ERROR' || !plan) {
    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p03-error">
        <Alert tone="danger" title={pt.p03.loadErrorTitle} description={pt.p03.loadErrorBody} />
        <div>
          <Button variant="secondary" onClick={onRetryLoad} data-testid="p03-retry-error">
            {pt.common.retryButton}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="screen-p03-plan">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-300">
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              <span>{pt.p03.stepBadge}</span>
            </div>
            <h2 className="text-2xl font-bold text-white">{pt.p03.heading}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{pt.p03.subheading}</p>
          </div>
          {onViewProgress && (
            <Button
              variant="secondary"
              size="md"
              onClick={onViewProgress}
              data-testid="p03-view-progress"
              className="flex-shrink-0"
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>{pt.common.viewProgressButton}</span>
            </Button>
          )}
        </div>

        <Alert tone="warning" title={pt.common.unvalidatedBadge} description={pt.p03.demoConfigNotice} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-800 px-4 py-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
            <span>{pt.p03.readOnlyNote}</span>
          </span>
          <span className="font-mono text-amber-200">
            {pt.p03.thresholdConfigLabel}: {plan.painStopThreshold}/10
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {plan.assignedExercises.map((assignment) => (
          <ExercisePlanCard
            key={assignment.exerciseId}
            assignment={assignment}
            pt={pt}
            onSelectExercise={onSelectExercise}
          />
        ))}
      </div>
    </div>
  );
};
