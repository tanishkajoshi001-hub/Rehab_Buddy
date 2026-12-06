import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  PatientDataPort,
  PatientPlan,
  PatientSessionRecord,
  RehabTrackingController,
  SupportedLanguage,
} from '../../shared/contracts';
import { APP_ROUTES } from '../../shared/contracts';
import { Container } from '../../shared/ui';
import { CheckCircle2 } from 'lucide-react';
import { useAppShell } from '../../app/providers/useAppShell';
import { backendClient, createPatientDataPort } from '../../shared/adapters';
import { getPatientTranslations } from '../i18n';
import { ProgressScreen } from '../progress';
import { DEMO_PATIENT_ID } from './demo/mockPatientDataPort';
import { PatientDashboard } from './components';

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
  const [doctorMessage, setDoctorMessage] = useState<string | null>(null);
  const [progressSessions, setProgressSessions] = useState<PatientSessionRecord[]>([]);
  const [progressLoading, setProgressLoading] = useState<boolean>(false);
  const [progressError, setProgressError] = useState<string | null>(null);

  const [patientTopTab, setPatientTopTab] = useState<'home' | 'plan' | 'progress' | 'dashboard'>(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'progress') return 'progress';
      if (tabParam === 'dashboard') return 'dashboard';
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
      void backendClient
        .getPatientDoctorMessage(resolvedPatientId)
        .then((res) => {
          if (res.message) {
            setDoctorMessage(res.message);
          }
        })
        .catch(() => {
          try {
            const localMsg = window.localStorage.getItem(
              `rehabbuddy.doctorMessage.${resolvedPatientId}`
            );
            if (localMsg) setDoctorMessage(localMsg);
          } catch {
            // ignore
          }
        });
    });
  }, [loadAssignedPlan, loadProgressSessions, resolvedPatientId]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('rehabbuddy:patient-tab-sync', { detail: patientTopTab }));
  }, [patientTopTab]);

  useEffect(() => {
    const onTabChange = (evt: Event) => {
      const tab = (evt as CustomEvent<'home' | 'plan' | 'progress' | 'dashboard'>).detail;
      if (tab === 'home' || tab === 'plan' || tab === 'progress' || tab === 'dashboard') {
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
              <p className="text-xs text-[#111C16]" data-testid="patient-doctor-message">
                {doctorMessage ??
                  (activeLanguage === 'hi'
                    ? 'अभी डॉक्टर का कोई नया संदेश नहीं है।'
                    : 'No new message from your doctor yet.')}
              </p>
            </div>
            <div className="bg-white border border-[#E5EAE7] rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-[#111C16]">
                {activeLanguage === 'hi' ? 'मदद चाहिए?' : 'Need help?'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate(APP_ROUTES.TRACKING)}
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
          onBackToPlan={() => setPatientTopTab('home')}
          onBackToSummary={() => setPatientTopTab('home')}
        />
      )}

      {/* Dashboard View */}
      {patientTopTab === 'dashboard' && (
        <PatientDashboard
          sessions={progressSessions}
          plan={plan}
          language={activeLanguage}
          onStartExercise={(exerciseId) =>
            navigate(`${APP_ROUTES.TRACKING}?exerciseId=${encodeURIComponent(exerciseId)}`)
          }
        />
      )}
    </Container>
  );
};
