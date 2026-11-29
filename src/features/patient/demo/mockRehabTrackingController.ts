/**
 * @fileoverview Deterministic MockRehabTrackingController for Demo & Testing.
 * Reference: RehabBuddy Person 4 PRD (Section 6.1) & `src/shared/contracts/motion.ts`.
 *
 * Notice:
 * - Conforms strictly to Person 3's RehabTrackingController interface.
 * - Never accesses getUserMedia, MediaPipe, angle math, or rep evaluation logic.
 * - Emits deterministic TrackingSnapshots for isolated development & automated tests.
 */

import type {
  ExerciseDefinition,
  RehabTrackingController,
  TrackingSessionResult,
  TrackingSnapshot,
} from '../../../shared/contracts';

export interface MockControllerOptions {
  initialStatus?: TrackingSnapshot['status'];
  startedAtIso?: string;
  endedAtIso?: string;
  defaultAccuracyPercent?: number | null;
  defaultAverageFps?: number | null;
}

const INITIAL_MOCK_SNAPSHOT: TrackingSnapshot = {
  status: 'idle',
  updatedAt: 0,
  formStatus: 'not_evaluated',
  phase: 'waiting',
  angleDeg: null,
  repCount: 0,
  repGoal: null,
  holdElapsedMs: 0,
  holdGoalMs: null,
  holdComplete: false,
  feedbackCode: null,
  confidence: null,
  fps: null,
  missingLandmarks: [],
  errorCode: null,
};

export class MockRehabTrackingController implements RehabTrackingController {
  private listeners: Set<(snapshot: TrackingSnapshot) => void> = new Set();
  private snapshot: TrackingSnapshot;
  private activeDefinition: ExerciseDefinition | null = null;
  private isMediaAttached = false;
  private isPaused = false;
  private isStopped = false;
  private isDisposed = false;
  private startedAtIso: string;
  private endedAtIsoOverride?: string;
  private defaultAccuracyPercent: number | null;
  private defaultAverageFps: number | null;
  private sequenceTick = 1000;

  constructor(options: MockControllerOptions = {}) {
    this.startedAtIso = options.startedAtIso ?? '2026-11-30T00:00:00.000Z';
    this.endedAtIsoOverride = options.endedAtIso;
    this.defaultAccuracyPercent =
      options.defaultAccuracyPercent === undefined ? 88 : options.defaultAccuracyPercent;
    this.defaultAverageFps =
      options.defaultAverageFps === undefined ? 30 : options.defaultAverageFps;
    this.snapshot = {
      ...INITIAL_MOCK_SNAPSHOT,
      status: options.initialStatus ?? 'idle',
      updatedAt: this.nextTimestamp(),
      missingLandmarks: [],
    };
  }

  private nextTimestamp(): number {
    this.sequenceTick += 100;
    return this.sequenceTick;
  }

  private publish(next: TrackingSnapshot): void {
    if (this.isDisposed) return;
    this.snapshot = {
      ...next,
      missingLandmarks: [...next.missingLandmarks],
    };
    this.listeners.forEach((listener) => {
      listener(this.getSnapshot());
    });
  }

  public async attachMedia(
    _video: HTMLVideoElement,
    _overlay: HTMLCanvasElement
  ): Promise<void> {
    if (this.isDisposed) return;
    this.isMediaAttached = true;
    this.publish({
      ...this.snapshot,
      status: 'ready',
      errorCode: null,
      updatedAt: this.nextTimestamp(),
    });
  }

  public async startExercise(definition: ExerciseDefinition): Promise<void> {
    if (this.isDisposed) return;
    this.activeDefinition = definition;
    this.isPaused = false;
    this.isStopped = false;

    const holdGoalMs =
      definition.holdSeconds !== null ? definition.holdSeconds * 1000 : null;

    this.publish({
      ...INITIAL_MOCK_SNAPSHOT,
      status: this.isMediaAttached ? 'ready' : 'ready',
      updatedAt: this.nextTimestamp(),
      formStatus: 'not_evaluated',
      phase: 'waiting',
      repCount: 0,
      repGoal: definition.repGoal,
      holdElapsedMs: 0,
      holdGoalMs,
      holdComplete: false,
      feedbackCode: 'MOVE_TOWARD_TARGET',
      confidence: 0.95,
      fps: this.defaultAverageFps,
      missingLandmarks: [],
      errorCode: null,
    });
  }

  public pause(reason?: string): void {
    if (this.isDisposed || this.isStopped) return;
    this.isPaused = true;
    const structuredCode =
      reason && /^[A-Z0-9_]+$/.test(reason) ? reason : 'SESSION_PAUSED';

    this.publish({
      ...this.snapshot,
      status: 'paused',
      feedbackCode: structuredCode,
      updatedAt: this.nextTimestamp(),
    });
  }

  public async resume(): Promise<void> {
    if (this.isDisposed || this.isStopped || !this.activeDefinition) return;
    this.isPaused = false;
    this.publish({
      ...this.snapshot,
      status: 'ready',
      feedbackCode: 'MOVE_TOWARD_TARGET',
      updatedAt: this.nextTimestamp(),
    });
  }

  public async stop(): Promise<TrackingSessionResult> {
    const exerciseId = this.activeDefinition?.id ?? 'elbow_flexion_extension_rep';
    const repGoal = this.activeDefinition?.repGoal ?? null;
    const holdGoalMs =
      this.activeDefinition?.holdSeconds !== null &&
      this.activeDefinition?.holdSeconds !== undefined
        ? this.activeDefinition.holdSeconds * 1000
        : null;

    const goalMet =
      (repGoal !== null && this.snapshot.repCount >= repGoal) ||
      (holdGoalMs !== null && this.snapshot.holdElapsedMs >= holdGoalMs);

    const stopReason: TrackingSessionResult['stopReason'] = goalMet
      ? 'completed'
      : 'user_stopped';

    const finalRepCount = this.snapshot.repCount;
    const finalHoldMs = this.snapshot.holdElapsedMs;

    if (!this.isStopped) {
      this.isStopped = true;
      this.isPaused = false;
      this.publish({
        ...this.snapshot,
        status: 'completed',
        phase: 'complete',
        feedbackCode: goalMet ? 'EXERCISE_COMPLETE' : this.snapshot.feedbackCode,
        updatedAt: this.nextTimestamp(),
      });
    }

    return {
      exerciseId,
      startedAt: this.startedAtIso,
      endedAt: this.endedAtIsoOverride ?? '2026-11-30T00:01:30.000Z',
      repCount: finalRepCount,
      holdCompletedMs: finalHoldMs,
      accuracyPercent: this.defaultAccuracyPercent,
      correctFrames: this.defaultAccuracyPercent !== null ? 88 : 0,
      evaluatedFrames: this.defaultAccuracyPercent !== null ? 100 : 0,
      averageFps: this.defaultAverageFps,
      stopReason,
    };
  }

  public getSnapshot(): TrackingSnapshot {
    return {
      ...this.snapshot,
      missingLandmarks: [...this.snapshot.missingLandmarks],
    };
  }

  public subscribe(listener: (snapshot: TrackingSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async dispose(): Promise<void> {
    // Clear subscribers before resetting state so teardown emits no spurious events.
    this.listeners.clear();
    this.isDisposed = true;
    this.isStopped = true;
    this.isPaused = false;
  }

  /**
   * Deterministic test/demo helper to emit controlled snapshot states
   * (no-op once stopped/frozen or disposed).
   */
  public emitMockSnapshot(patch: Partial<TrackingSnapshot>): void {
    if (this.isDisposed || this.isStopped || this.isPaused) return;
    this.publish({
      ...this.snapshot,
      ...patch,
      missingLandmarks: patch.missingLandmarks ?? this.snapshot.missingLandmarks,
      updatedAt: patch.updatedAt ?? this.nextTimestamp(),
    });
  }

  /**
   * Advances deterministic demo progress for the active exercise definition
   * without requiring UI components to compute reps, hold durations, or goals.
   */
  public advanceDemoProgress(): void {
    if (this.isDisposed || this.isStopped || this.isPaused || !this.activeDefinition) {
      return;
    }

    if (this.activeDefinition.mode === 'hold') {
      const goalMs =
        this.activeDefinition.holdSeconds !== null
          ? this.activeDefinition.holdSeconds * 1000
          : 3000;
      const nextHoldMs = Math.min(goalMs, this.snapshot.holdElapsedMs + 1000);
      const reached = nextHoldMs >= goalMs;
      this.publish({
        ...this.snapshot,
        status: reached ? 'completed' : 'tracking',
        formStatus: 'correct',
        phase: reached ? 'complete' : 'holding',
        angleDeg: 62,
        holdElapsedMs: nextHoldMs,
        holdGoalMs: goalMs,
        holdComplete: reached,
        feedbackCode: reached ? 'EXERCISE_COMPLETE' : 'TARGET_REACHED',
        confidence: 0.94,
        missingLandmarks: [],
        errorCode: null,
        updatedAt: this.nextTimestamp(),
      });
      return;
    }

    const goalReps = this.activeDefinition.repGoal ?? 10;
    const nextReps = Math.min(goalReps, this.snapshot.repCount + 1);
    const reached = nextReps >= goalReps;
    this.publish({
      ...this.snapshot,
      status: reached ? 'completed' : 'tracking',
      formStatus: 'correct',
      phase: reached ? 'complete' : 'returning',
      angleDeg: reached ? 158 : 72,
      repCount: nextReps,
      repGoal: goalReps,
      feedbackCode: reached ? 'EXERCISE_COMPLETE' : 'RETURN_TO_START',
      confidence: 0.95,
      missingLandmarks: [],
      errorCode: null,
      updatedAt: this.nextTimestamp(),
    });
  }
}

export function createMockRehabTrackingController(
  options?: MockControllerOptions
): MockRehabTrackingController {
  return new MockRehabTrackingController(options);
}
