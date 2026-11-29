import { describe, it, expect, vi } from 'vitest';
import type { PatientDataPort, TrackingSessionResult } from '../../../shared/contracts';
import {
  ELBOW_FLEXION_EXTENSION_REP,
  ELBOW_ISOMETRIC_HOLD,
} from '../../rehab-tracking/config/exercises';
import {
  DEMO_PATIENT_ID,
  MockPatientDataPort,
  createDemoPatientPlan,
} from '../demo/mockPatientDataPort';
import { MockRehabTrackingController } from '../demo/mockRehabTrackingController';
import {
  mapTrackingResultToSessionRecord,
  persistSessionIfConsented,
} from '../mappers/sessionRecordMapper';
import {
  evaluatePostSessionPain,
  evaluatePreSessionPain,
} from '../safety/painSafety';

describe('Pain Safety Gates (PRD Section 5.3 & Screen P04/P08)', () => {
  it('allows valid pain scores strictly below configured threshold including 0 boundary', () => {
    const zeroEval = evaluatePreSessionPain(0, 7);
    expect(zeroEval.allowedToProceed).toBe(true);
    expect(zeroEval.thresholdExceeded).toBe(false);
    expect(zeroEval.failureReason).toBeNull();

    const belowEval = evaluatePreSessionPain(6, 7);
    expect(belowEval.allowedToProceed).toBe(true);
    expect(belowEval.thresholdExceeded).toBe(false);
  });

  it('blocks session start when pre-session pain meets or exceeds threshold (including 10)', () => {
    const equalEval = evaluatePreSessionPain(7, 7);
    expect(equalEval.allowedToProceed).toBe(false);
    expect(equalEval.thresholdExceeded).toBe(true);
    expect(equalEval.shouldContactDoctor).toBe(true);
    expect(equalEval.failureReason).toBe('PAIN_THRESHOLD_REACHED');

    const maxEval = evaluatePreSessionPain(10, 7);
    expect(maxEval.allowedToProceed).toBe(false);
    expect(maxEval.thresholdExceeded).toBe(true);
    expect(maxEval.shouldContactDoctor).toBe(true);
  });

  it('fails safely when painStopThreshold is missing or invalid', () => {
    for (const badThreshold of [undefined, null, Number.NaN, -1, 11]) {
      const result = evaluatePreSessionPain(2, badThreshold);
      expect(result.allowedToProceed).toBe(false);
      expect(result.failureReason).toBe('MISSING_OR_INVALID_THRESHOLD');
      expect(result.stopReason).toBe('invalid_pain_threshold');
    }
  });

  it('rejects missing or out-of-range pain ratings', () => {
    expect(evaluatePreSessionPain(null, 7).failureReason).toBe('PAIN_RATING_REQUIRED');
    expect(evaluatePreSessionPain(-1, 7).failureReason).toBe('INVALID_PAIN_RATING');
    expect(evaluatePreSessionPain(11, 7).failureReason).toBe('INVALID_PAIN_RATING');
    expect(evaluatePreSessionPain(3.5, 7).failureReason).toBe('INVALID_PAIN_RATING');
  });

  it('flags post-session threshold exceedance for doctor alert without blocking summary', () => {
    const postEval = evaluatePostSessionPain(8, 7);
    expect(postEval.thresholdExceeded).toBe(true);
    expect(postEval.shouldContactDoctor).toBe(true);
    expect(postEval.failureReason).toBe('PAIN_THRESHOLD_REACHED');
  });
});

describe('Tracking Result Mapping & Consent Persistence (PRD Section 6.3)', () => {
  it('maps rep-mode result and preserves null holdGoalMs and null accuracyPercent', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 7 });
    const assignment = plan.assignedExercises[0]; // elbow_flexion_extension_rep
    const result: TrackingSessionResult = {
      exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
      startedAt: '2026-11-30T00:00:00.000Z',
      endedAt: '2026-11-30T00:01:45.000Z',
      repCount: 6,
      holdCompletedMs: 0,
      accuracyPercent: null,
      correctFrames: 0,
      evaluatedFrames: 0,
      averageFps: 30,
      stopReason: 'user_stopped',
    };

    const record = mapTrackingResultToSessionRecord({
      id: 'rec-rep-1',
      plan,
      assignment,
      result,
      painBefore: 2,
      painAfter: 4,
      derivedDataConsentGranted: true,
      derivedDataConsentAt: '2026-11-29T23:59:00.000Z',
    });

    expect(record).toEqual({
      id: 'rec-rep-1',
      patientId: DEMO_PATIENT_ID,
      exerciseId: 'elbow_flexion_extension_rep',
      startedAt: '2026-11-30T00:00:00.000Z',
      endedAt: '2026-11-30T00:01:45.000Z',
      repsCompleted: 6,
      repGoal: 10,
      holdCompletedMs: 0,
      holdGoalMs: null,
      accuracyPercent: null,
      painBefore: 2,
      painAfter: 4,
      derivedDataConsentGranted: true,
      derivedDataConsentAt: '2026-11-29T23:59:00.000Z',
      stopReason: 'user_stopped',
      durationSeconds: 105,
    });
  });

  it('maps hold-mode result with holdSeconds * 1000 and preserves null repGoal', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 7 });
    const assignment = plan.assignedExercises[1]; // elbow_isometric_hold
    const result: TrackingSessionResult = {
      exerciseId: ELBOW_ISOMETRIC_HOLD.id,
      startedAt: '2026-11-30T00:00:00.000Z',
      endedAt: '2026-11-30T00:00:12.500Z',
      repCount: 0,
      holdCompletedMs: 3000,
      accuracyPercent: 91,
      correctFrames: 91,
      evaluatedFrames: 100,
      averageFps: 30,
      stopReason: 'completed',
    };

    const record = mapTrackingResultToSessionRecord({
      id: 'rec-hold-1',
      plan,
      assignment,
      result,
      painBefore: 1,
      painAfter: 2,
      derivedDataConsentGranted: false,
      derivedDataConsentAt: '2026-11-29T23:59:00.000Z',
    });

    expect(record.repGoal).toBeNull();
    expect(record.holdGoalMs).toBe(3000);
    expect(record.holdCompletedMs).toBe(3000);
    expect(record.accuracyPercent).toBe(91);
    expect(record.durationSeconds).toBe(12.5);
    expect(record.derivedDataConsentGranted).toBe(false);
    expect(record.derivedDataConsentAt).toBeNull();
  });

  it('never calls PatientDataPort.saveSession when derivedDataConsentGranted is false', async () => {
    const saveSessionSpy = vi.fn().mockResolvedValue(undefined);
    const dataPort: PatientDataPort = {
      getAssignedPlan: vi.fn().mockResolvedValue(null),
      saveSession: saveSessionSpy,
      listSessions: vi.fn().mockResolvedValue([]),
    };
    const plan = createDemoPatientPlan();
    const record = mapTrackingResultToSessionRecord({
      id: 'rec-no-consent',
      plan,
      assignment: plan.assignedExercises[0],
      result: {
        exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
        startedAt: '2026-11-30T00:00:00.000Z',
        endedAt: '2026-11-30T00:01:00.000Z',
        repCount: 5,
        holdCompletedMs: 0,
        accuracyPercent: 85,
        correctFrames: 85,
        evaluatedFrames: 100,
        averageFps: 30,
        stopReason: 'user_stopped',
      },
      painBefore: 2,
      painAfter: 2,
      derivedDataConsentGranted: false,
      derivedDataConsentAt: null,
    });

    const outcome = await persistSessionIfConsented(dataPort, record);
    expect(outcome).toBe('skipped_no_consent');
    expect(saveSessionSpy).not.toHaveBeenCalled();
  });
});

describe('Demo Adapters Contract Conformance', () => {
  it('MockPatientDataPort returns the two agreed demo elbow exercises and prevents duplicate saves', async () => {
    const port = new MockPatientDataPort({ initialSessions: [] });
    const plan = await port.getAssignedPlan(DEMO_PATIENT_ID);
    expect(plan).not.toBeNull();
    expect(plan?.assignedExercises.map((e) => e.exerciseId)).toEqual([
      'elbow_flexion_extension_rep',
      'elbow_isometric_hold',
    ]);
    expect(plan?.assignedExercises.every((e) => e.demoAssetPath !== null)).toBe(true);

    const record = mapTrackingResultToSessionRecord({
      id: 'idempotent-1',
      plan: plan!,
      assignment: plan!.assignedExercises[0],
      result: {
        exerciseId: 'elbow_flexion_extension_rep',
        startedAt: '2026-11-30T00:00:00.000Z',
        endedAt: '2026-11-30T00:01:00.000Z',
        repCount: 4,
        holdCompletedMs: 0,
        accuracyPercent: 80,
        correctFrames: 80,
        evaluatedFrames: 100,
        averageFps: 30,
        stopReason: 'user_stopped',
      },
      painBefore: 1,
      painAfter: 2,
      derivedDataConsentGranted: true,
      derivedDataConsentAt: '2026-11-30T00:00:00.000Z',
    });

    await port.saveSession(record);
    await port.saveSession(record);
    const saved = await port.listSessions(DEMO_PATIENT_ID);
    expect(saved).toHaveLength(1);
  });

  it('MockRehabTrackingController freezes totals on stop() and clears listeners on dispose()', async () => {
    const controller = new MockRehabTrackingController();
    await controller.startExercise(ELBOW_FLEXION_EXTENSION_REP);
    controller.advanceDemoProgress();
    controller.advanceDemoProgress();

    const stoppedResult = await controller.stop();
    expect(stoppedResult.repCount).toBe(2);

    // Later emissions after stop() must not mutate counts
    controller.advanceDemoProgress();
    controller.emitMockSnapshot({ repCount: 9 });
    expect(controller.getSnapshot().repCount).toBe(2);

    const listener = vi.fn();
    controller.subscribe(listener);
    await controller.dispose();
    expect(listener).not.toHaveBeenCalled();
  });
});
