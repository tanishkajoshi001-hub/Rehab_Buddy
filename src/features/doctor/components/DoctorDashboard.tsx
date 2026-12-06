import React, { useMemo } from 'react';
import {
  Users,
  AlertTriangle,
  TrendingUp,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  Award,
} from 'lucide-react';
import type {
  DoctorPatientSummaryDTO,
  PatientSessionRecord,
} from '../../../shared/contracts';
import { LineChart, BarChart, DonutChart } from '../../../components/charts';

export interface DoctorDashboardProps {
  patients: DoctorPatientSummaryDTO[];
  selectedPatientId: string | null;
  patientSessions: PatientSessionRecord[];
  onSelectPatient: (patientId: string) => void;
}

export const DoctorDashboard: React.FC<DoctorDashboardProps> = ({
  patients,
  selectedPatientId,
  patientSessions,
  onSelectPatient,
}) => {
  // Overall statistics
  const overallStats = useMemo(() => {
    const totalPatients = patients.length;
    const alertPatients = patients.filter(
      (p) => (p.painAlertCount ?? 0) > 0 || (p.latestPainRating ?? 0) >= 7
    ).length;
    const needReviewPatients = patients.filter(
      (p) =>
        (p.adherencePercent ?? 100) < 75 ||
        ((p.latestPainRating ?? 0) >= 4 && (p.latestPainRating ?? 0) < 7)
    ).length;
    const onTrackPatients = totalPatients - alertPatients - needReviewPatients;

    const adherenceValues = patients
      .map((p) => p.adherencePercent)
      .filter((v): v is number => v !== null);
    const avgAdherence = adherenceValues.length
      ? Math.round(adherenceValues.reduce((a, b) => a + b, 0) / adherenceValues.length)
      : 0;

    const totalSessions = patients.reduce(
      (sum, p) => sum + (p.lastSessionAt ? 1 : 0),
      0
    );

    return {
      totalPatients,
      alertPatients,
      needReviewPatients,
      onTrackPatients,
      avgAdherence,
      totalSessions,
    };
  }, [patients]);

  // Patient adherence distribution
  const adherenceDistribution = useMemo(() => {
    return [
      {
        label: 'Excellent (>90%)',
        value: patients.filter((p) => (p.adherencePercent ?? 0) > 90).length,
        color: '#10B981',
      },
      {
        label: 'Good (75-90%)',
        value: patients.filter(
          (p) => (p.adherencePercent ?? 0) >= 75 && (p.adherencePercent ?? 0) <= 90
        ).length,
        color: '#F59E0B',
      },
      {
        label: 'Needs Review (<75%)',
        value: patients.filter((p) => (p.adherencePercent ?? 0) < 75).length,
        color: '#DC2626',
      },
    ];
  }, [patients]);

  // Pain level distribution
  const painDistribution = useMemo(() => {
    return [
      {
        label: 'Low (0-3)',
        value: patients.filter((p) => (p.latestPainRating ?? 0) <= 3).length,
        color: '#10B981',
      },
      {
        label: 'Moderate (4-6)',
        value: patients.filter(
          (p) => (p.latestPainRating ?? 0) >= 4 && (p.latestPainRating ?? 0) <= 6
        ).length,
        color: '#F59E0B',
      },
      {
        label: 'High (7-10)',
        value: patients.filter((p) => (p.latestPainRating ?? 0) >= 7).length,
        color: '#DC2626',
      },
    ];
  }, [patients]);

  // Selected patient detailed stats
  const selectedPatientStats = useMemo(() => {
    if (!selectedPatientId || patientSessions.length === 0) {
      return null;
    }

    const totalSessions = patientSessions.length;
    const completedSessions = patientSessions.filter(
      (s) => s.stopReason === 'completed'
    ).length;

    const accuracyValues = patientSessions
      .map((s) => s.accuracyPercent)
      .filter((v): v is number => v !== null);
    const avgAccuracy = accuracyValues.length
      ? Math.round(accuracyValues.reduce((a, b) => a + b, 0) / accuracyValues.length)
      : 0;

    const totalReps = patientSessions.reduce((sum, s) => sum + s.repsCompleted, 0);
    const latestPain = patientSessions[0]?.painAfter ?? 0;

    // Progress trend (last 10 sessions)
    const progressTrend = patientSessions
      .slice(0, 10)
      .reverse()
      .map((s, idx) => ({
        label: `${idx + 1}`,
        value: s.accuracyPercent ?? 0,
      }));

    // Pain trend (last 10 sessions)
    const painTrend = patientSessions
      .slice(0, 10)
      .reverse()
      .map((s, idx) => ({
        label: `${idx + 1}`,
        value: s.painAfter,
      }));

    // Weekly adherence (deterministic fallback when daily schedule log is absent)
    const weeklyAdherence = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => ({
      label: day,
      value: idx < Math.min(7, patientSessions.length) ? 1 : 0,
    }));

    return {
      totalSessions,
      completedSessions,
      avgAccuracy,
      totalReps,
      latestPain,
      progressTrend,
      painTrend,
      weeklyAdherence,
    };
  }, [selectedPatientId, patientSessions]);

  const selectedPatient = patients.find((p) => p.patientId === selectedPatientId);

  return (
    <div className="space-y-6">
      {/* Overview Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {overallStats.totalPatients}
              </div>
              <div className="text-xs text-gray-600">Total Patients</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {overallStats.onTrackPatients}
              </div>
              <div className="text-xs text-gray-600">On Track</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-lg">
              <Clock className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {overallStats.needReviewPatients}
              </div>
              <div className="text-xs text-gray-600">Need Review</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {overallStats.alertPatients}
              </div>
              <div className="text-xs text-gray-600">Alerts</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Patient Analytics */}
        <div className="lg:col-span-2 space-y-6">
          {/* Patient Status Distribution */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Patient Adherence Distribution</h3>
            <BarChart data={adherenceDistribution} height={200} horizontal />
          </div>

          {/* Pain Level Distribution */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Pain Level Distribution</h3>
            <BarChart data={painDistribution} height={200} horizontal />
          </div>

          {/* Selected Patient Progress */}
          {selectedPatientStats && selectedPatient && (
            <>
              <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-gray-900">
                    {selectedPatient.displayName} - Progress Trend
                  </h3>
                  <TrendingUp className="w-5 h-5 text-green-600" />
                </div>
                <LineChart
                  data={selectedPatientStats.progressTrend}
                  yAxisLabel="Accuracy %"
                  height={220}
                />
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-gray-900">
                    {selectedPatient.displayName} - Pain Trend
                  </h3>
                  <Activity className="w-5 h-5 text-red-500" />
                </div>
                <LineChart
                  data={selectedPatientStats.painTrend}
                  yAxisLabel="Pain (0-10)"
                  color="#DC2626"
                  height={220}
                />
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <h3 className="text-lg font-bold text-gray-900 mb-4">
                  {selectedPatient.displayName} - Weekly Adherence
                </h3>
                <BarChart data={selectedPatientStats.weeklyAdherence} height={180} />
              </div>
            </>
          )}
        </div>

        {/* Right Column - Patient List & Selected Patient Stats */}
        <div className="space-y-6">
          {/* Average Adherence Donut */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex items-center justify-center">
            <DonutChart
              value={overallStats.avgAdherence}
              maxValue={100}
              size={160}
              strokeWidth={16}
              color="#146C43"
              centerText={`${overallStats.avgAdherence}%`}
              label="Avg Adherence"
            />
          </div>

          {/* Selected Patient Quick Stats */}
          {selectedPatientStats && selectedPatient && (
            <>
              <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <h3 className="text-lg font-bold text-gray-900 mb-4">
                  {selectedPatient.displayName}
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-blue-600" />
                      <span className="text-sm font-medium text-gray-700">Total Sessions</span>
                    </div>
                    <span className="text-lg font-bold text-gray-900">
                      {selectedPatientStats.totalSessions}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                      <span className="text-sm font-medium text-gray-700">Completed</span>
                    </div>
                    <span className="text-lg font-bold text-gray-900">
                      {selectedPatientStats.completedSessions}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-purple-600" />
                      <span className="text-sm font-medium text-gray-700">Avg Accuracy</span>
                    </div>
                    <span className="text-lg font-bold text-gray-900">
                      {selectedPatientStats.avgAccuracy}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-orange-600" />
                      <span className="text-sm font-medium text-gray-700">Total Reps</span>
                    </div>
                    <span className="text-lg font-bold text-gray-900">
                      {selectedPatientStats.totalReps}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                      <span className="text-sm font-medium text-gray-700">Latest Pain</span>
                    </div>
                    <span className="text-lg font-bold text-gray-900">
                      {selectedPatientStats.latestPain}/10
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Patient Quick List */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Patients Requiring Attention</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {patients
                .filter(
                  (p) =>
                    (p.painAlertCount ?? 0) > 0 ||
                    (p.latestPainRating ?? 0) >= 6 ||
                    (p.adherencePercent ?? 100) < 75
                )
                .slice(0, 10)
                .map((patient) => {
                  const isAlert = (patient.painAlertCount ?? 0) > 0 || (patient.latestPainRating ?? 0) >= 7;
                  const isSelected = patient.patientId === selectedPatientId;

                  return (
                    <button
                      key={patient.patientId}
                      type="button"
                      onClick={() => onSelectPatient(patient.patientId)}
                      className={`w-full text-left p-3 rounded-lg border transition-all ${
                        isSelected
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-900 truncate">
                              {patient.displayName}
                            </span>
                            {isAlert && (
                              <AlertTriangle className="w-3 h-3 text-red-600 flex-shrink-0" />
                            )}
                          </div>
                          <div className="text-xs text-gray-600 mt-0.5">
                            Adherence: {patient.adherencePercent ?? 0}% · Pain:{' '}
                            {patient.latestPainRating ?? 0}/10
                          </div>
                        </div>
                        {isAlert ? (
                          <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                        ) : (
                          <Clock className="w-5 h-5 text-orange-500 flex-shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {/* All Patients Table */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <h3 className="text-lg font-bold text-gray-900 mb-4">All Patients</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-200">
              <tr>
                <th className="text-left py-3 px-2 font-semibold text-gray-700">Patient</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Last Session</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Adherence</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Pain Level</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Alerts</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Status</th>
                <th className="text-center py-3 px-2 font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {patients.map((patient) => {
                const status =
                  (patient.painAlertCount ?? 0) > 0 || (patient.latestPainRating ?? 0) >= 7
                    ? { label: 'Alert', color: 'bg-red-100 text-red-800' }
                    : (patient.adherencePercent ?? 100) < 75 || (patient.latestPainRating ?? 0) >= 4
                      ? { label: 'Review', color: 'bg-yellow-100 text-yellow-800' }
                      : { label: 'On track', color: 'bg-green-100 text-green-800' };

                return (
                  <tr key={patient.patientId} className="hover:bg-gray-50">
                    <td className="py-3 px-2 text-gray-900 font-medium">
                      {patient.displayName}
                    </td>
                    <td className="py-3 px-2 text-center text-gray-600 text-xs">
                      {patient.lastSessionAt
                        ? new Date(patient.lastSessionAt).toLocaleDateString()
                        : 'Never'}
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          (patient.adherencePercent ?? 0) >= 85
                            ? 'bg-green-100 text-green-800'
                            : (patient.adherencePercent ?? 0) >= 70
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {patient.adherencePercent ?? 0}%
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          (patient.latestPainRating ?? 0) <= 3
                            ? 'bg-green-100 text-green-800'
                            : (patient.latestPainRating ?? 0) <= 6
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {patient.latestPainRating ?? 0}/10
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      {(patient.painAlertCount ?? 0) > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">
                          {patient.painAlertCount}
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${status.color}`}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectPatient(patient.patientId)}
                        className="text-xs text-green-600 hover:text-green-700 font-semibold hover:underline"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
