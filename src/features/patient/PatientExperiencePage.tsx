import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  PatientDataPort,
  PatientPlan,
  PatientSessionRecord,
  RehabTrackingController,
  SupportedLanguage,
} from '../../shared/contracts';
import { APP_ROUTES } from '../../shared/contracts';
import { Alert, Container } from '../../shared/ui';
import { CheckCircle2 } from 'lucide-react';
import { useAppShell } from '../../app/providers/useAppShell';
import { createPatientDataPort } from '../../shared/adapters';
import { getPatientTranslations } from '../i18n';
import { ProgressScreen } from '../progress';
import { DEMO_PATIENT_ID } from './demo/mockPatientDataPort';

export interface PatientExperiencePageProps {
  dataPort?: PatientDataPort;
  trackingController?: RehabTrackingController;
  patientId?: string;
}

export const PatientExperiencePage: React.FC<PatientExperiencePageProps> = ({
  dataPort: externalDataPort,
  patientId,
}) => {
  const { language, navigate, authSession } = useAppShell();
  const activeLanguage: SupportedLanguage = language;
  const pt = getPatientTranslations(activeLanguage);

  const activeDataPort = useMemo<PatientDataPort>(
    () => externalDataPort ?? createPatientDataPort(),
    [externalDataPort]
  );
  const resolvedPatientId = patientId ?? authSession?.userId ?? DEMO_PATIENT_ID;

  const [plan, setPlan] = useState<PatientPlan | null>(null);
  const [selectedPainQuick, setSelectedPainQuick] = useState<number>(2);
  const [progressSessions, setProgressSessions] = useState<PatientSessionRecord[]>([]);
  const [progressLoading, setProgressLoading] = useState<boolean>(false);
  const [progressError, setProgressError] = useState<string | null>(null);

  const [patientTopTab, setPatientTopTab] = useState<'home' | 'plan' | 'progress'>(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'plan' || tabParam === 'progress') return tabParam;
    }
    return 'home';
  });

  const loadAssignedPlan = useCallback(async () => {
    try {
      const loaded = await activeDataPort.getAssignedPlan(resolvedPatientId);
      setPlan(loaded);
    } catch {
      setPlan(null);
    }
  }, [activeDataPort, resolvedPatientId]);

  const loadProgressSessions = useCallback(async () => {
    setProgressLoading(true);
    setProgressError(null);
    try {
      const rows = await activeDataPort.listSessions(resolvedPatientId);
      setProgressSessions(rows);
    } catch (err) {
      setProgressError(err instanceof Error ? err.message : 'Unable to load progress.');
    } finally {
      setProgressLoading(false);
    }
  }, [activeDataPort, resolvedPatientId]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadAssignedPlan();
      void loadProgressSessions();
    });
  }, [loadAssignedPlan, loadProgressSessions]);

  useEffect(() => {
    const onTabChange = (evt: Event) => {
      const tab = (evt as CustomEvent<'home' | 'plan' | 'progress'>).detail;
      if (tab === 'home' || tab === 'plan' || tab === 'progress') {
        setPatientTopTab(tab);
        window.dispatchEvent(new CustomEvent('rehabbuddy:patient-tab-sync', { detail: tab }));
      }
    };
    window.addEventListener('rehabbuddy:patient-tab', onTabChange);
    return () => window.removeEventListener('rehabbuddy:patient-tab', onTabChange);
  }, []);

  const completedTodayIds = useMemo(() => {
    const ids = new Set<string>();
    const todayStr = new Date().toISOString().slice(0, 10);
    for (const s of progressSessions) {
      if (s.stopReason === 'completed' && s.endedAt.slice(0, 10) === todayStr) {
        ids.add(s.exerciseId);
      }
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(
          `rehabbuddy.completedToday.${resolvedPatientId}.${todayStr}`
        );
        if (raw) {
          for (const id of JSON.parse(raw) as string[]) {
            ids.add(id);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return ids;
  }, [progressSessions, resolvedPatientId]);

  const firstExercise =
    plan?.assignedExercises.find((ex) => !completedTodayIds.has(ex.exerciseId)) ??
    plan?.assignedExercises[0] ??
    null;

  return (
    <Container maxWidth="lg" className="px-0 py-2 flex flex-col gap-5">
      {/* Patient Home Hero Card */}
      <div className="rounded-2xl bg-[#146C43] text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <p className="text-xs font-medium text-[#D1FAE5]">
            {authSession?.displayName
              ? `${activeLanguage === 'hi' ? 'सुप्रभात' : 'Good morning'}, ${authSession.displayName}`
              : activeLanguage === 'hi'
                ? 'अगला अभ्यास'
                : 'Next exercise'}
          </p>
          <h2 className="text-2xl font-bold text-white mt-1">
            {firstExercise?.displayName ??
              (activeLanguage === 'hi' ? 'कोहनी मोड़ना (Elbow Bend)' : 'Elbow Bend')}
          </h2>
          <p className="text-sm text-[#D1FAE5] mt-0.5">
            {firstExercise
              ? firstExercise.trackingDefinition.mode === 'hold'
                ? `Hold ${firstExercise.trackingDefinition.holdSeconds ?? 3} seconds`
                : `${firstExercise.trackingDefinition.repGoal ?? 10} reps`
              : activeLanguage === 'hi'
                ? '10 दोहराव, 3 सेकंड रुकें'
                : '10 reps, hold 3 seconds'}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            navigate(
              firstExercise
                ? `${APP_ROUTES.TRACKING}?exerciseId=${encodeURIComponent(firstExercise.exerciseId)}`
                : APP_ROUTES.TRACKING
            )
          }
          className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#F2F5F3] text-[#111C16] text-sm font-semibold transition-colors shadow-sm"
          data-testid="patient-launch-mediapipe-btn"
        >
          {activeLanguage === 'hi' ? 'कैमरे से शुरू करें' : 'Start with camera'}
        </button>
      </div>

      {/* Patient Home Dashboard */}
      {patientTopTab === 'home' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-4">
            {plan && plan.assignedExercises.length > 0 && (
              <div
                className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3"
                data-testid="patient-todays-plan-rows"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111C16]">
                      {activeLanguage === 'hi' ? 'आज की योजना' : "Today's plan"}
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      {plan.assignedExercises.length} exercise
                      {plan.assignedExercises.length === 1 ? '' : 's'} recommended by your doctor
                      {plan.durationDays ? ` · ${plan.durationDays} days` : ''}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#F0F3F1]">
                  {plan.assignedExercises.map((ex, idx) => {
                    const isHold = ex.trackingDefinition.mode === 'hold';
                    const isDone = completedTodayIds.has(ex.exerciseId);
                    const goalText = isHold
                      ? `Hold ${ex.trackingDefinition.holdSeconds ?? 3}s`
                      : `${ex.trackingDefinition.repGoal ?? 10} reps`;
                    return (
                      <div
                        key={ex.exerciseId}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
                            <span>
                              {idx + 1}. {ex.displayName}
                            </span>
                            {isDone && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#146C43] text-[11px] font-bold"
                                data-testid={`patient-done-badge-${ex.exerciseId}`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {activeLanguage === 'hi' ? 'पूर्ण' : 'Done'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#6B7280]">
                            {goalText}
                            {plan.durationDays ? ` · ${plan.durationDays} days plan` : ''}
                          </div>
                        </div>
                        {isDone ? (
                          <span
                            className="px-4 py-1.5 rounded-lg bg-[#E6F4EC] border border-[#B7DEC7] text-[#146C43] text-xs font-semibold inline-flex items-center gap-1.5"
                            data-testid={`patient-start-exercise-${ex.exerciseId}`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{activeLanguage === 'hi' ? 'पूर्ण (Done)' : 'Done'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `${APP_ROUTES.TRACKING}?exerciseId=${encodeURIComponent(ex.exerciseId)}`
                              )
                            }
                            data-testid={`patient-start-exercise-${ex.exerciseId}`}
                            className="px-4 py-1.5 rounded-lg bg-[#146C43] hover:bg-[#115C39] text-white text-xs font-semibold transition-colors"
                          >
                            {activeLanguage === 'hi' ? 'शुरू करें' : 'Start'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#111C16]">
                  {activeLanguage === 'hi' ? 'इस सप्ताह' : 'This week'}
                </span>
                <span className="text-xs font-semibold text-[#146C43]">
                  {activeLanguage === 'hi' ? '5 दिन की स्ट्रीक' : '5 day streak'}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2 text-center">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <div
                      className={`w-9 h-9 rounded-full ${
                        idx < 5 ? 'bg-[#146C43]' : 'bg-[#E5EAE7]'
                      }`}
                    />
                    <span className="text-xs text-[#6B7280]">{day}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-4">
                <div className="text-xs text-[#6B7280]">Elbow range</div>
                <div className="text-2xl font-bold text-[#111C16] mt-1">118°</div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-4">
                <div className="text-xs text-[#6B7280]">Form accuracy</div>
                <div className="text-2xl font-bold text-[#111C16] mt-1">88%</div>
              </div>
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-4">
                <div className="text-xs text-[#6B7280]">Pain</div>
                <div className="text-2xl font-bold text-[#111C16] mt-1">2 / 10</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#E6F4EC] border border-[#C6E6D2] rounded-xl p-4 space-y-1">
              <div className="text-xs font-bold text-[#146C43]">
                {activeLanguage === 'hi' ? 'डॉक्टर का संदेश' : 'Message from your doctor'}
              </div>
              <p className="text-xs text-[#111C16]">
                {activeLanguage === 'hi'
                  ? 'अच्छी प्रगति। इस सप्ताह यही योजना जारी रखें।'
                  : 'Good progress. Keep the same plan this week.'}
              </p>
            </div>
            <div className="bg-white border border-[#E5EAE7] rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-[#111C16]">
                {activeLanguage === 'hi' ? 'मदद चाहिए?' : 'Need help?'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPatientTopTab('plan')}
                  className="px-3 py-2 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#111C16]"
                >
                  Log pain
                </button>
                <button
                  type="button"
                  onClick={() => navigate(APP_ROUTES.TRACKING)}
                  className="px-3 py-2 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#B91C1C]"
                >
                  Call clinic
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Today's Plan View */}
      {patientTopTab === 'plan' && (
        <div className="space-y-5" data-testid="screen-p03-plan">
          <div>
            <h2 className="text-2xl font-bold text-[#111C16]">
              {activeLanguage === 'hi' ? 'आज की योजना' : "Today's plan"}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {plan?.assignedExercises.length ?? 0} exercise
              {(plan?.assignedExercises.length ?? 0) === 1 ? '' : 's'} recommended by your doctor
              {plan?.durationDays ? ` · ${plan.durationDays} days` : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
                <div className="text-sm font-semibold text-[#111C16]">
                  {activeLanguage === 'hi'
                    ? 'अभी आपका दर्द कैसा है?'
                    : 'How is your pain right now?'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {[0, 2, 4, 6, 8, 10].map((val) => {
                    const active = selectedPainQuick === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSelectedPainQuick(val)}
                        className={`w-11 h-11 rounded-lg text-sm font-semibold border transition-colors ${
                          active
                            ? 'bg-[#146C43] text-white border-[#146C43]'
                            : 'bg-[#F7F9F8] text-[#111C16] border-[#E5EAE7] hover:bg-[#E6F4EC]'
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
                {plan && selectedPainQuick >= plan.painStopThreshold && (
                  <Alert
                    tone="danger"
                    title="Pain Above Safety Threshold"
                    description={`Your pain (${selectedPainQuick}/10) is at or above your doctor's stop threshold (${plan.painStopThreshold}/10). Please rest and contact your doctor before exercising.`}
                  />
                )}
              </div>

              <div className="space-y-3" data-testid="patient-todays-plan-rows">
                {(plan?.assignedExercises ?? []).map((ex, idx) => {
                  const isHold = ex.trackingDefinition.mode === 'hold';
                  const isDone = completedTodayIds.has(ex.exerciseId);
                  const goalText = isHold
                    ? `hold ${ex.trackingDefinition.holdSeconds ?? 3} seconds`
                    : `${ex.trackingDefinition.repGoal ?? 10} reps`;
                  const isFirst = idx === 0;
                  const blockedByPain = Boolean(
                    plan && selectedPainQuick >= plan.painStopThreshold
                  );
                  return (
                    <div
                      key={ex.exerciseId}
                      className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                        isFirst
                          ? 'bg-[#E6F4EC] border-[#C6E6D2]'
                          : 'bg-white border-[#E5EAE7]'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-[#111C16] flex items-center gap-2">
                          <span>{ex.displayName}</span>
                          {isDone && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#146C43] text-[11px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              {activeLanguage === 'hi' ? 'पूर्ण' : 'Done'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          {goalText}
                          {plan?.durationDays ? ` · ${plan.durationDays} days plan` : ''}
                        </div>
                      </div>
                      {isDone ? (
                        <span
                          className="px-4 py-2 rounded-lg bg-[#E6F4EC] border border-[#B7DEC7] text-[#146C43] text-xs font-semibold inline-flex items-center gap-1.5"
                          data-testid={`patient-start-exercise-${ex.exerciseId}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{activeLanguage === 'hi' ? 'पूर्ण (Done)' : 'Done'}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={blockedByPain}
                          onClick={() =>
                            navigate(
                              `${APP_ROUTES.TRACKING}?exerciseId=${encodeURIComponent(ex.exerciseId)}`
                            )
                          }
                          data-testid={`patient-start-exercise-${ex.exerciseId}`}
                          className="px-4 py-2 rounded-lg bg-[#146C43] hover:bg-[#115C39] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                        >
                          {activeLanguage === 'hi' ? 'शुरू करें' : 'Start'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#6B7280]">
                Plan set by your doctor. Stop if pain increases.
              </p>
            </div>

            <div className="lg:col-span-4 bg-white border border-[#E5EAE7] rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-[#111C16]">Set up your laptop camera</div>
              <div className="divide-y divide-[#F0F3F1] text-xs text-[#4B5563]">
                <p className="py-2">Place the laptop on a table, screen tilted slightly up</p>
                <p className="py-2">Stand or sit about 2 meters away</p>
                <p className="py-2">Keep your whole arm or leg in view</p>
                <p className="py-2">Use a bright room, with light in front of you</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Progress View */}
      {patientTopTab === 'progress' && (
        <ProgressScreen
          pt={pt}
          language={activeLanguage}
          loading={progressLoading}
          error={progressError}
          sessions={progressSessions}
          hasLatestSummary={false}
          onRetry={() => void loadProgressSessions()}
          onBackToPlan={() => setPatientTopTab('plan')}
          onBackToSummary={() => setPatientTopTab('home')}
        />
      )}
    </Container>
  );
};
