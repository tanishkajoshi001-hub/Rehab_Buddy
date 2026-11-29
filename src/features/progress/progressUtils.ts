/**
 * @fileoverview Pure aggregation helpers for Patient Progress (Screen P10).
 * Reference: RehabBuddy Person 4 PRD (Screen P10, Sections 8.1 & 9.1).
 *
 * Rules:
 * - Derives metrics strictly from PatientSessionRecord[] returned by PatientDataPort.
 * - Preserves missing accuracyPercent as null (never 0 or fabricated trends).
 */

import type { PatientSessionRecord, SupportedLanguage } from '../../shared/contracts';

export interface DailyProgressBucket {
  dateKey: string;
  dateLabel: string;
  sessionsCount: number;
  repsCompleted: number;
  holdCompletedSeconds: number;
  averageAccuracyPercent: number | null;
}

export interface ProgressAggregate {
  totalSessions: number;
  totalReps: number;
  totalHoldSeconds: number;
  dailyBuckets: DailyProgressBucket[];
  maxDailyReps: number;
}

export function buildProgressAggregate(
  sessions: readonly PatientSessionRecord[],
  language: SupportedLanguage
): ProgressAggregate {
  const sorted = [...sessions].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)
  );

  const bucketsMap = new Map<
    string,
    {
      dateKey: string;
      sampleDate: Date;
      sessionsCount: number;
      repsCompleted: number;
      holdCompletedMs: number;
      accuracyValues: number[];
    }
  >();

  let totalReps = 0;
  let totalHoldMs = 0;

  for (const record of sorted) {
    totalReps += record.repsCompleted;
    totalHoldMs += record.holdCompletedMs;

    const parsed = new Date(record.startedAt);
    const dateKey = Number.isNaN(parsed.getTime())
      ? record.startedAt.slice(0, 10)
      : `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
          parsed.getDate()
        ).padStart(2, '0')}`;

    let bucket = bucketsMap.get(dateKey);
    if (!bucket) {
      bucket = {
        dateKey,
        sampleDate: Number.isNaN(parsed.getTime()) ? new Date(0) : parsed,
        sessionsCount: 0,
        repsCompleted: 0,
        holdCompletedMs: 0,
        accuracyValues: [],
      };
      bucketsMap.set(dateKey, bucket);
    }

    bucket.sessionsCount += 1;
    bucket.repsCompleted += record.repsCompleted;
    bucket.holdCompletedMs += record.holdCompletedMs;
    if (record.accuracyPercent !== null) {
      bucket.accuracyValues.push(record.accuracyPercent);
    }
  }

  const formatter = new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    month: 'short',
    day: 'numeric',
  });

  const dailyBuckets: DailyProgressBucket[] = Array.from(bucketsMap.values()).map((bucket) => ({
    dateKey: bucket.dateKey,
    dateLabel: Number.isNaN(bucket.sampleDate.getTime())
      ? bucket.dateKey
      : formatter.format(bucket.sampleDate),
    sessionsCount: bucket.sessionsCount,
    repsCompleted: bucket.repsCompleted,
    holdCompletedSeconds: Math.round((bucket.holdCompletedMs / 1000) * 10) / 10,
    averageAccuracyPercent:
      bucket.accuracyValues.length > 0
        ? Math.round(
            bucket.accuracyValues.reduce((sum, val) => sum + val, 0) /
              bucket.accuracyValues.length
          )
        : null,
  }));

  const maxDailyReps = dailyBuckets.reduce(
    (max, bucket) => Math.max(max, bucket.repsCompleted),
    0
  );

  return {
    totalSessions: sorted.length,
    totalReps,
    totalHoldSeconds: Math.round((totalHoldMs / 1000) * 10) / 10,
    dailyBuckets,
    maxDailyReps,
  };
}
