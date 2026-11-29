import React from 'react';
import { ArrowLeft, BarChart3, RefreshCw } from 'lucide-react';
import type { PatientSessionRecord, SupportedLanguage } from '../../shared/contracts';
import { Alert, Button, Card, Loading } from '../../shared/ui';
import type { PatientTranslations } from '../i18n';
import { buildProgressAggregate } from './progressUtils';

export interface ProgressScreenProps {
  pt: PatientTranslations;
  language: SupportedLanguage;
  loading: boolean;
  error: string | null;
  sessions: readonly PatientSessionRecord[];
  hasLatestSummary: boolean;
  onRetry: () => void;
  onBackToPlan: () => void;
  onBackToSummary: () => void;
}

function formatTableDate(iso: string, language: SupportedLanguage): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    dateStyle: 'medium',
  }).format(date);
}

export const ProgressScreen: React.FC<ProgressScreenProps> = ({
  pt,
  language,
  loading,
  error,
  sessions,
  hasLatestSummary,
  onRetry,
  onBackToPlan,
  onBackToSummary,
}) => {
  if (loading) {
    return (
      <Card data-testid="screen-p10-loading">
        <Loading label={pt.p10.loadingLabel} />
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p10-error">
        <Alert
          tone="danger"
          title={pt.p10.loadErrorTitle}
          description={pt.p10.loadErrorBody}
        />
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onRetry} data-testid="p10-retry">
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{pt.common.retryButton}</span>
          </Button>
          <Button variant="ghost" onClick={onBackToPlan} data-testid="p10-error-back-plan">
            {pt.p10.backToPlanButton}
          </Button>
        </div>
      </Card>
    );
  }

  if (sessions.length === 0) {
    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p10-empty">
        <div className="space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
            {pt.p10.stepBadge}
          </span>
          <h2 className="text-2xl font-bold text-white">{pt.p10.heading}</h2>
        </div>

        <Alert tone="info" title={pt.p10.emptyTitle} description={pt.p10.emptyBody} />

        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onBackToPlan} data-testid="p10-empty-back-plan">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p10.backToPlanButton}</span>
          </Button>
          {hasLatestSummary && (
            <Button variant="ghost" onClick={onBackToSummary} data-testid="p10-back-summary">
              {pt.p10.backToSummaryButton}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  const aggregate = buildProgressAggregate(sessions, language);

  return (
    <div className="flex flex-col gap-5" data-testid="screen-p10-progress">
      <Card className="flex flex-col gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-300">
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p10.stepBadge}</span>
          </div>
          <h2 className="text-2xl font-bold text-white">{pt.p10.heading}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{pt.p10.subheading}</p>
        </div>

        {/* Neutral observed summary metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <span className="block text-xs text-slate-400">{pt.p10.summarySessionsLabel}</span>
            <span className="block text-2xl font-bold text-white mt-1" data-testid="p10-total-sessions">
              {aggregate.totalSessions}
            </span>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <span className="block text-xs text-slate-400">{pt.p10.summaryRepsLabel}</span>
            <span className="block text-2xl font-bold text-brand-300 mt-1" data-testid="p10-total-reps">
              {aggregate.totalReps}
            </span>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <span className="block text-xs text-slate-400">{pt.p10.summaryHoldLabel}</span>
            <span className="block text-2xl font-bold text-brand-300 mt-1" data-testid="p10-total-hold">
              {aggregate.totalHoldSeconds}s
            </span>
          </div>
        </div>

        {/* Accessible day-wise visual chart */}
        <section aria-labelledby="p10-chart-heading" className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-3">
          <div>
            <h3 id="p10-chart-heading" className="text-base font-semibold text-white">
              {pt.p10.chartTitle}
            </h3>
            <p className="text-xs text-slate-400">{pt.p10.chartSubtitle}</p>
          </div>

          <div
            role="list"
            aria-label={pt.p10.chartTitle}
            className="space-y-3 pt-1"
            data-testid="p10-daily-chart"
          >
            {aggregate.dailyBuckets.map((bucket) => {
              const barPercent =
                aggregate.maxDailyReps > 0
                  ? Math.round((bucket.repsCompleted / aggregate.maxDailyReps) * 100)
                  : 0;
              return (
                <div key={bucket.dateKey} role="listitem" className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">{bucket.dateLabel}</span>
                    <span className="text-slate-300">
                      {bucket.repsCompleted} {pt.p10.colReps} • {bucket.holdCompletedSeconds}s{' '}
                      {pt.p10.colHold} • {pt.p10.colAccuracy}:{' '}
                      {bucket.averageAccuracyPercent !== null
                        ? `${bucket.averageAccuracyPercent}%`
                        : pt.common.notAvailable}
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${barPercent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Accessible data table summary */}
        <section aria-labelledby="p10-table-heading" className="space-y-3">
          <h3 id="p10-table-heading" className="text-base font-semibold text-white">
            {pt.p10.tableTitle}
          </h3>
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs text-slate-200 border-collapse">
              <thead className="bg-slate-950 text-slate-300 uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colDate}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colExercise}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colReps}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colHold}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colAccuracy}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colPain}</th>
                  <th className="px-3 py-2.5 border-b border-slate-800">{pt.p10.colOutcome}</th>
                </tr>
              </thead>
              <tbody>
                {[...sessions].reverse().map((record) => {
                  const exerciseLabel =
                    pt.exercises[record.exerciseId]?.displayName ?? record.exerciseId;
                  const stopLabel =
                    pt.p09.stopReasons[record.stopReason] ?? record.stopReason;
                  return (
                    <tr
                      key={record.id}
                      className="border-b border-slate-800/70 last:border-b-0 bg-slate-900/40"
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {formatTableDate(record.startedAt, language)}
                      </td>
                      <td className="px-3 py-2.5">{exerciseLabel}</td>
                      <td className="px-3 py-2.5 font-mono">
                        {record.repsCompleted}
                        {record.repGoal !== null ? `/${record.repGoal}` : ''}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {(record.holdCompletedMs / 1000).toFixed(1)}s
                        {record.holdGoalMs !== null
                          ? `/${(record.holdGoalMs / 1000).toFixed(1)}s`
                          : ''}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {record.accuracyPercent !== null
                          ? `${record.accuracyPercent}%`
                          : pt.common.notAvailable}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {record.painBefore} → {record.painAfter}
                      </td>
                      <td className="px-3 py-2.5">{stopLabel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button
            variant="secondary"
            size="lg"
            onClick={onBackToPlan}
            data-testid="p10-back-plan"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p10.backToPlanButton}</span>
          </Button>

          {hasLatestSummary && (
            <Button
              variant="ghost"
              size="lg"
              onClick={onBackToSummary}
              data-testid="p10-back-summary"
            >
              {pt.p10.backToSummaryButton}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
