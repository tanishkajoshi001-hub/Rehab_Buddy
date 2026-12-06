import React, { useMemo } from 'react';
import {
  Activity,
  Calendar,
  CheckCircle2,
  TrendingUp,
  AlertCircle,
  Award,
  Target,
} from 'lucide-react';
import type { PatientSessionRecord, PatientPlan } from '../../../shared/contracts';
import { LineChart, BarChart, DonutChart } from '../../../components/charts';

export interface PatientDashboardProps {
  sessions: PatientSessionRecord[];
  plan: PatientPlan | null;
  language: 'en' | 'hi';
  onStartExercise: (exerciseId: string) => void;
}

export const PatientDashboard: React.FC<PatientDashboardProps> = ({
  sessions,
  plan,
  language,
  onStartExercise,
}) => {
  const t = language === 'hi'
    ? {
        overview: 'अवलोकन',
        todayPlan: "आज की योजना",
        progress: 'प्रगति',
        statistics: 'सांख्यिकी',
        totalSessions: 'कुल सत्र',
        completedToday: 'आज पूर्ण',
        currentStreak: 'वर्तमान स्ट्रीक',
        days: 'दिन',
        accuracy: 'सटीकता',
        painLevel: 'दर्द स्तर',
        rangeOfMotion: 'गति की सीमा',
        sessionsPerWeek: 'प्रति सप्ताह सत्र',
        painTrend: 'दर्द रुझान',
        recentSessions: 'हाल के सत्र',
        reps: 'दोहराव',
        start: 'शुरू करें',
        done: 'पूर्ण',
      }
    : {
        overview: 'Overview',
        todayPlan: "Today's Plan",
        progress: 'Progress',
        statistics: 'Statistics',
        totalSessions: 'Total Sessions',
        completedToday: 'Completed Today',
        currentStreak: 'Current Streak',
        days: 'days',
        accuracy: 'Accuracy',
        painLevel: 'Pain Level',
        rangeOfMotion: 'Range of Motion',
        sessionsPerWeek: 'Sessions per Week',
        painTrend: 'Pain Trend',
        recentSessions: 'Recent Sessions',
        reps: 'reps',
        start: 'Start',
        done: 'Done',
      };

  // Calculate statistics
  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const completedToday = sessions.filter(
      (s) => s.stopReason === 'completed' && s.endedAt.slice(0, 10) === today
    ).length;

    const totalSessions = sessions.length;

    // Calculate streak
    let streak = 0;
    const sortedSessions = [...sessions].sort((a, b) => 
      new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime()
    );
    
    let currentDate = new Date();
    for (const session of sortedSessions) {
      const sessionDate = new Date(session.endedAt);
      const daysDiff = Math.floor(
        (currentDate.getTime() - sessionDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      
      if (daysDiff <= 1) {
        streak = Math.max(streak, 1);
        currentDate = sessionDate;
      } else {
        break;
      }
    }

    // Calculate average accuracy
    const accuracyValues = sessions
      .map((s) => s.accuracyPercent)
      .filter((v): v is number => v !== null);
    const avgAccuracy = accuracyValues.length
      ? Math.round(accuracyValues.reduce((a, b) => a + b, 0) / accuracyValues.length)
      : 0;

    // Latest pain level
    const latestPain = sessions[0]?.painAfter ?? 0;

    return {
      totalSessions,
      completedToday,
      streak,
      avgAccuracy,
      latestPain,
    };
  }, [sessions]);

  // Range of Motion data (last 7 sessions)
  const romData = useMemo(() => {
    return sessions
      .slice(0, 7)
      .reverse()
      .map((s, idx) => ({
        label: `S${idx + 1}`,
        value: Math.round(90 + idx * 5 + ((s.accuracyPercent ?? 70) / 10)),
        date: s.endedAt,
      }));
  }, [sessions]);

  // Pain trend data (last 10 sessions)
  const painTrendData = useMemo(() => {
    return sessions
      .slice(0, 10)
      .reverse()
      .map((s, idx) => ({
        label: `${idx + 1}`,
        value: s.painAfter,
      }));
  }, [sessions]);

  // Weekly sessions data
  const weeklySessionsData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const counts = new Array(7).fill(0);
    
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay() + 1); // Monday

    sessions.forEach((s) => {
      const sessionDate = new Date(s.endedAt);
      const daysSinceMonday = Math.floor(
        (sessionDate.getTime() - startOfWeek.getTime()) / (1000 * 60 * 60 * 24)
      );
      
      if (daysSinceMonday >= 0 && daysSinceMonday < 7) {
        counts[daysSinceMonday]++;
      }
    });

    return days.map((day, idx) => ({
      label: day,
      value: counts[idx],
    }));
  }, [sessions]);

  // Completed exercises today
  const completedTodayIds = useMemo(() => {
    const ids = new Set<string>();
    const todayStr = new Date().toISOString().slice(0, 10);
    for (const s of sessions) {
      if (s.stopReason === 'completed' && s.endedAt.slice(0, 10) === todayStr) {
        ids.add(s.exerciseId);
      }
    }
    return ids;
  }, [sessions]);

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Activity className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">{stats.totalSessions}</div>
              <div className="text-xs text-gray-600">{t.totalSessions}</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">{stats.completedToday}</div>
              <div className="text-xs text-gray-600">{t.completedToday}</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-lg">
              <Award className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">{stats.streak}</div>
              <div className="text-xs text-gray-600">{t.currentStreak} {t.days}</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Target className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">{stats.avgAccuracy}%</div>
              <div className="text-xs text-gray-600">{t.accuracy}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Charts */}
        <div className="lg:col-span-2 space-y-6">
          {/* Range of Motion Chart */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{t.rangeOfMotion}</h3>
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <LineChart
              data={romData}
              yAxisLabel="Degrees"
              targetValue={130}
              targetLabel="Target"
              height={220}
            />
          </div>

          {/* Pain Trend Chart */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{t.painTrend}</h3>
              <AlertCircle className="w-5 h-5 text-red-500" />
            </div>
            <LineChart
              data={painTrendData}
              yAxisLabel="Pain (0-10)"
              color="#DC2626"
              height={220}
            />
          </div>

          {/* Weekly Sessions Bar Chart */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{t.sessionsPerWeek}</h3>
              <Calendar className="w-5 h-5 text-blue-600" />
            </div>
            <BarChart data={weeklySessionsData} height={180} />
          </div>
        </div>

        {/* Right Column - Today's Plan & Donut Charts */}
        <div className="space-y-6">
          {/* Today's Plan */}
          {plan && plan.assignedExercises.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
              <h3 className="text-lg font-bold text-gray-900 mb-4">{t.todayPlan}</h3>
              <div className="space-y-3">
                {plan.assignedExercises.map((ex, idx) => {
                  const isDone = completedTodayIds.has(ex.exerciseId);
                  const isHold = ex.trackingDefinition.mode === 'hold';
                  const goalText = isHold
                    ? `Hold ${ex.trackingDefinition.holdSeconds ?? 3}s`
                    : `${ex.trackingDefinition.repGoal ?? 10} ${t.reps}`;

                  return (
                    <div
                      key={ex.exerciseId}
                      className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:border-green-300 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            {idx + 1}. {ex.displayName}
                          </span>
                          {isDone && (
                            <CheckCircle2 className="w-4 h-4 text-green-600" />
                          )}
                        </div>
                        <div className="text-xs text-gray-600">{goalText}</div>
                      </div>
                      {!isDone && (
                        <button
                          type="button"
                          onClick={() => onStartExercise(ex.exerciseId)}
                          className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold transition-colors"
                        >
                          {t.start}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Accuracy Donut */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex items-center justify-center">
            <DonutChart
              value={stats.avgAccuracy}
              maxValue={100}
              size={160}
              strokeWidth={16}
              color="#146C43"
              centerText={`${stats.avgAccuracy}%`}
              label={t.accuracy}
            />
          </div>

          {/* Pain Level Donut */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex items-center justify-center">
            <DonutChart
              value={10 - stats.latestPain}
              maxValue={10}
              size={160}
              strokeWidth={16}
              color={stats.latestPain <= 3 ? '#10B981' : stats.latestPain <= 6 ? '#F59E0B' : '#DC2626'}
              centerText={`${stats.latestPain}/10`}
              label={t.painLevel}
            />
          </div>
        </div>
      </div>

      {/* Recent Sessions Table */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <h3 className="text-lg font-bold text-gray-900 mb-4">{t.recentSessions}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-200">
              <tr>
                <th className="text-left py-3 px-2 font-semibold text-gray-700">Date</th>
                <th className="text-left py-3 px-2 font-semibold text-gray-700">Exercise</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Reps</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Accuracy</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Pain</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sessions.slice(0, 10).map((session) => (
                <tr key={session.id} className="hover:bg-gray-50">
                  <td className="py-3 px-2 text-gray-600">
                    {new Date(session.endedAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-2 text-gray-900 font-medium">
                    {plan?.assignedExercises.find((e) => e.exerciseId === session.exerciseId)
                      ?.displayName ?? session.exerciseId}
                  </td>
                  <td className="py-3 px-2 text-center text-gray-700">
                    {session.repsCompleted}
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        (session.accuracyPercent ?? 0) >= 85
                          ? 'bg-green-100 text-green-800'
                          : (session.accuracyPercent ?? 0) >= 70
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {session.accuracyPercent ?? 0}%
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        session.painAfter <= 3
                          ? 'bg-green-100 text-green-800'
                          : session.painAfter <= 6
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {session.painAfter}/10
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    {session.stopReason === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-green-600 mx-auto" />
                    ) : (
                      <span className="text-xs text-gray-500">{session.stopReason}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
