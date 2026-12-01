import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  RehabTrackingControllerImpl,
  ELBOW_FLEXION_EXTENSION_REP,
  ELBOW_ISOMETRIC_HOLD,
  ELBOW_GENTLE_FLEXION_REP,
} from '../features/rehab-tracking';
import { poseService } from '../features/pose/services/poseService';
import { evaluatePreSessionPain, evaluatePostSessionPain } from '../features/patient/safety/painSafety';
import {
  createInitialPatientWorkflow,
  reducePatientWorkflow,
} from '../features/patient/workflow/patientWorkflow';
import { createDemoPatientPlan } from '../features/patient/demo/mockPatientDataPort';
import { PatientVoiceCoach } from '../features/i18n/voiceCoach';
import type { NormalizedLandmark } from '../types/pose';

function make33Landmarks(angleDeg: number, visibility = 0.95): NormalizedLandmark[] {
  const landmarks: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
  // Position joints in 1280x720 pixel coordinates normalized back to [0..1]
  // so aspect-ratio-corrected angleCalculator yields the exact planar angle.
  const rad = (angleDeg * Math.PI) / 180;
  const lenPx = 150;
  landmarks[11] = { x: 0.5, y: (360 - lenPx) / 720, z: 0, visibility };
  landmarks[13] = { x: 0.5, y: 0.5, z: 0, visibility };
  landmarks[15] = {
    x: (640 + lenPx * Math.sin(rad)) / 1280,
    y: (360 - lenPx * Math.cos(rad)) / 720,
    z: 0,
    visibility,
  };
  return landmarks;
}

describe('Mission 11 QA: Real RehabTrackingController, Pain Safety & Voice Regression', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('drives RehabTrackingControllerImpl through real rep cycle, low-confidence gating, pause/resume hold, stop, and dispose', async () => {
    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    vi.spyOn(poseService, 'getActiveDelegate').mockReturnValue('GPU');
    vi.spyOn(poseService, 'getAverageLatencyMs').mockReturnValue(8);
    vi.spyOn(poseService, 'getP95LatencyMs').mockReturnValue(12);
    const closeSpy = vi.spyOn(poseService, 'close').mockImplementation(() => undefined);

    let currentLandmarks: NormalizedLandmark[] | null = make33Landmarks(165, 0.95);
    vi.spyOn(poseService, 'detectVideoFrame').mockImplementation(() => ({
      landmarks: currentLandmarks,
      isNewFrame: true,
      inferenceTimeMs: 8,
      avgInferenceTimeMs: 8,
      p95InferenceTimeMs: 12,
      inferenceFps: 30,
      cameraFps: 30,
      activeDelegate: 'GPU',
      mappedJoints: null,
    }));

    const stopTrackSpy = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrackSpy }] } as unknown as MediaStream;
    const mockVideo = {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
      paused: false,
      ended: false,
      srcObject: fakeStream,
    } as unknown as HTMLVideoElement;
    const mockCtx = {
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      roundRect: vi.fn(),
      setLineDash: vi.fn(),
      quadraticCurveTo: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      measureText: vi.fn().mockReturnValue({ width: 40 }),
      strokeRect: vi.fn(),
    };
    const mockCanvas = {
      width: 1280,
      height: 720,
      getContext: vi.fn().mockReturnValue(mockCtx),
    } as unknown as HTMLCanvasElement;

    const ctrl = new RehabTrackingControllerImpl(ELBOW_FLEXION_EXTENSION_REP);
    const snapshots = [];
    ctrl.subscribe((s) => snapshots.push(s));

    await ctrl.attachMedia(mockVideo, mockCanvas);
    await ctrl.startExercise(ELBOW_FLEXION_EXTENSION_REP);

    // 1. Extended start position (~165 deg)
    nowMs = 1200;
    ctrl.processCurrentVideoFrame();
    expect(ctrl.getSnapshot().repCount).toBe(0);
    expect(ctrl.getSnapshot().angleDeg).toBeGreaterThanOrEqual(155);
    expect(ctrl.getSnapshot().angleDeg).toBeLessThanOrEqual(175);

    // 2. Low-confidence occlusion (< 0.65 threshold) -> insufficient_data
    currentLandmarks = make33Landmarks(165, 0.25);
    nowMs = 1400;
    ctrl.processCurrentVideoFrame();
    expect(ctrl.getSnapshot().formStatus).toBe('insufficient_data');

    // 3. Move into flexion target (60 deg), hold >= 200ms targetEntryDwellMs without duplicate counts
    currentLandmarks = make33Landmarks(60, 0.95);
    nowMs = 1600;
    ctrl.processCurrentVideoFrame();
    nowMs = 1900;
    ctrl.processCurrentVideoFrame();
    expect(ctrl.getSnapshot().repCount).toBe(0);

    // 4. Return to extended start (165 deg) -> rep increments exactly once
    currentLandmarks = make33Landmarks(165, 0.95);
    nowMs = 2200;
    ctrl.processCurrentVideoFrame();
    nowMs = 2400;
    ctrl.processCurrentVideoFrame();
    expect(ctrl.getSnapshot().repCount).toBe(1);

    const repResult = await ctrl.stop();
    expect(repResult.repCount).toBe(1);
    expect(repResult.exerciseId).toBe(ELBOW_FLEXION_EXTENSION_REP.id);

    // 5. Hold mode + Pause / Resume verification (stepping at realistic <=250ms frame intervals < maxTrackingGapMs)
    await ctrl.startExercise(ELBOW_ISOMETRIC_HOLD);
    currentLandmarks = make33Landmarks(60, 0.95);
    for (let t = 3000; t <= 4600; t += 250) {
      nowMs = t;
      ctrl.processCurrentVideoFrame();
    }
    const holdBeforePause = ctrl.getSnapshot().holdElapsedMs;
    expect(holdBeforePause).toBeGreaterThan(0);

    ctrl.pause('SESSION_PAUSED');
    expect(ctrl.getSnapshot().status).toBe('paused');
    nowMs = 8000;
    ctrl.processCurrentVideoFrame(); // ignored while paused
    expect(ctrl.getSnapshot().holdElapsedMs).toBe(holdBeforePause);

    await ctrl.resume();
    for (let t = 8100; t <= 10600; t += 250) {
      nowMs = t;
      ctrl.processCurrentVideoFrame();
    }
    expect(ctrl.getSnapshot().holdComplete).toBe(true);

    // 6. Dispose cleans up media tracks and closes pose service
    await ctrl.dispose();
    expect(stopTrackSpy).toHaveBeenCalledTimes(1);
    expect(mockVideo.srcObject).toBeNull();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps all 3 elbow exercises marked demo_unvalidated and consistent', () => {
    for (const def of [ELBOW_FLEXION_EXTENSION_REP, ELBOW_ISOMETRIC_HOLD, ELBOW_GENTLE_FLEXION_REP]) {
      expect(def.clinicianReviewStatus).toBe('demo_unvalidated');
      expect(def.bodyRegion).toBe('upper_limb');
      expect(def.angle.vertex).toBe('LEFT_ELBOW');
    }
  });

  it('enforces pain safety boundaries and prevents bypassing a safety stop via pause/resume', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 6 });

    expect(evaluatePreSessionPain(0, 6).allowedToProceed).toBe(true);
    expect(evaluatePreSessionPain(5, 6).allowedToProceed).toBe(true);
    expect(evaluatePreSessionPain(6, 6).allowedToProceed).toBe(false);
    expect(evaluatePreSessionPain(9, 6).shouldContactDoctor).toBe(true);
    expect(evaluatePreSessionPain(null, 6).failureReason).toBe('PAIN_RATING_REQUIRED');
    expect(evaluatePreSessionPain(-1, 6).failureReason).toBe('INVALID_PAIN_RATING');
    expect(evaluatePreSessionPain(11, 6).failureReason).toBe('INVALID_PAIN_RATING');
    expect(evaluatePreSessionPain(3.5, 6).failureReason).toBe('INVALID_PAIN_RATING');
    expect(evaluatePreSessionPain(2, undefined).failureReason).toBe('MISSING_OR_INVALID_THRESHOLD');
    expect(evaluatePostSessionPain(6, 6).thresholdExceeded).toBe(true);

    // Pause -> Safety Stop -> Attempted Resume/Start cannot re-enter ACTIVE
    let state = createInitialPatientWorkflow('en');
    state = reducePatientWorkflow(state, { type: 'SELECT_LANGUAGE', language: 'en', nextState: 'WELCOME' });
    state = reducePatientWorkflow(state, { type: 'ACKNOWLEDGE_WELCOME' });
    state = reducePatientWorkflow(state, {
      type: 'SET_CONSENT',
      cameraConsentGranted: true,
      derivedDataConsentGranted: true,
      timestamp: '2026-12-01T10:00:00.000Z',
    });
    state = reducePatientWorkflow(state, { type: 'PLAN_LOADED', plan });
    state = reducePatientWorkflow(state, { type: 'SELECT_EXERCISE', exerciseId: ELBOW_FLEXION_EXTENSION_REP.id });
    state = reducePatientWorkflow(state, { type: 'SUBMIT_PRE_PAIN', painRating: 2 });
    state = reducePatientWorkflow(state, { type: 'TRACKING_STATUS_UPDATED', ready: true });
    state = reducePatientWorkflow(state, { type: 'START_EXERCISE' });
    expect(state.state).toBe('ACTIVE');

    state = reducePatientWorkflow(state, { type: 'PAUSE_EXERCISE' });
    expect(state.state).toBe('PAUSED');

    state = reducePatientWorkflow(state, { type: 'STOP_SESSION', stopReason: 'safety_stop_pain', result: null });
    expect(state.state).toBe('STOPPED');
    expect(state.sessionFrozen).toBe(true);

    const afterAttemptedResume = reducePatientWorkflow(state, { type: 'RESUME_EXERCISE' });
    expect(afterAttemptedResume.state).toBe('STOPPED');
    const afterAttemptedStart = reducePatientWorkflow(state, { type: 'START_EXERCISE' });
    expect(afterAttemptedStart.state).toBe('STOPPED');
  });

  it('handles EN/HI voice fallback, throttling, mute persistence, and cancellation cleanly', () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    let installedVoices = [
      { name: 'Ravi EN', lang: 'en-IN' },
      { name: 'Hemant HI', lang: 'hi-IN' },
    ] as unknown as SpeechSynthesisVoice[];

    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => installedVoices,
        speak: speakMock,
        cancel: cancelMock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
      writable: true,
    });
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class {
      public text: string;
      public lang = '';
      public voice: SpeechSynthesisVoice | null = null;
      public rate = 1;
      constructor(t: string) {
        this.text = t;
      }
    };

    const coach = new PatientVoiceCoach({ language: 'en', minIntervalMs: 2500 });
    expect(coach.speak('Adjust arm.', { code: 'OUT_OF_RANGE', nowMs: 1000 })).toBe(true);
    expect(speakMock).toHaveBeenCalledTimes(1);

    // Repeated cue throttled inside 2500ms interval
    expect(coach.speak('Adjust arm.', { code: 'OUT_OF_RANGE', nowMs: 2000 })).toBe(false);
    expect(speakMock).toHaveBeenCalledTimes(1);

    // Language switch cancels pending speech and selects HI voice
    coach.setLanguage('hi');
    expect(cancelMock).toHaveBeenCalled();
    expect(coach.speak('बांह ठीक करें।', { code: 'OUT_OF_RANGE', nowMs: 5000 })).toBe(true);
    expect(speakMock.mock.calls[1][0].lang).toBe('hi-IN');

    // Unsupported voice fallback degrades cleanly without throwing or dispatching speak
    installedVoices = [{ name: 'Ravi EN', lang: 'en-IN' }] as unknown as SpeechSynthesisVoice[];
    coach.refreshVoices();
    expect(coach.speak('बांह ठीक करें।', { code: 'OUT_OF_RANGE', nowMs: 9000 })).toBe(false);

    // Muting cancels speech and persists across instances
    coach.setLanguage('en');
    coach.setMuted(true);
    expect(coach.speak('Hold steady.', { code: 'HOLD', nowMs: 12000 })).toBe(false);
    const reloadedCoach = new PatientVoiceCoach({ language: 'en' });
    expect(reloadedCoach.isMuted()).toBe(true);

    coach.dispose();
    reloadedCoach.dispose();
  });
});
