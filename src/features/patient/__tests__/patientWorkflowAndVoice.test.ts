import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { TrackingSessionResult } from '../../../shared/contracts';
import {
  DEFAULT_VOICE_MIN_INTERVAL_MS,
  PatientVoiceCoach,
  VOICE_MUTE_STORAGE_KEY,
} from '../../i18n/voiceCoach';
import { createDemoPatientPlan } from '../demo/mockPatientDataPort';
import {
  canEnterActiveSession,
  createInitialPatientWorkflow,
  reducePatientWorkflow,
} from '../workflow/patientWorkflow';

describe('Patient Workflow State Machine & Safety Invariants (PRD Section 5)', () => {
  it('blocks entering ACTIVE unless consent, pre-pain check, and tracking readiness are all satisfied', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 7 });
    let ctx = createInitialPatientWorkflow('en');
    ctx = reducePatientWorkflow(ctx, { type: 'SELECT_LANGUAGE', language: 'en', nextState: 'WELCOME' });
    ctx = reducePatientWorkflow(ctx, { type: 'ACKNOWLEDGE_WELCOME' });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SET_CONSENT',
      cameraConsentGranted: true,
      derivedDataConsentGranted: true,
      timestamp: '2026-11-30T00:00:00.000Z',
    });
    ctx = reducePatientWorkflow(ctx, { type: 'PLAN_LOADED', plan });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SELECT_EXERCISE',
      exerciseId: 'elbow_flexion_extension_rep',
    });

    // Cannot enter ACTIVE before pre-pain check
    expect(canEnterActiveSession(ctx)).toBe(false);

    // Pre-pain >= threshold enters SAFETY_BLOCKED and blocks CAMERA_SETUP/ACTIVE
    const blockedCtx = reducePatientWorkflow(ctx, { type: 'SUBMIT_PRE_PAIN', painRating: 7 });
    expect(blockedCtx.state).toBe('SAFETY_BLOCKED');
    expect(canEnterActiveSession(blockedCtx)).toBe(false);
    expect(reducePatientWorkflow(blockedCtx, { type: 'START_EXERCISE' }).state).toBe('SAFETY_BLOCKED');

    // Valid pre-pain enters CAMERA_SETUP, but START_EXERCISE is still blocked until tracking is ready
    let setupCtx = reducePatientWorkflow(ctx, { type: 'SUBMIT_PRE_PAIN', painRating: 3 });
    expect(setupCtx.state).toBe('CAMERA_SETUP');
    expect(canEnterActiveSession(setupCtx)).toBe(false);

    setupCtx = reducePatientWorkflow(setupCtx, { type: 'TRACKING_STATUS_UPDATED', ready: true });
    expect(setupCtx.state).toBe('READY');
    expect(canEnterActiveSession(setupCtx)).toBe(true);

    const activeCtx = reducePatientWorkflow(setupCtx, { type: 'START_EXERCISE' });
    expect(activeCtx.state).toBe('ACTIVE');
  });

  it('recovers from TRACKING_DEGRADED in place and resumes only when tracking is ready and pain check passes', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 7 });
    let ctx = createInitialPatientWorkflow('en');
    ctx = reducePatientWorkflow(ctx, { type: 'SELECT_LANGUAGE', language: 'en', nextState: 'CONSENT' });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SET_CONSENT',
      cameraConsentGranted: true,
      derivedDataConsentGranted: true,
      timestamp: '2026-11-30T00:00:00.000Z',
    });
    ctx = reducePatientWorkflow(ctx, { type: 'PLAN_LOADED', plan });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SELECT_EXERCISE',
      exerciseId: 'elbow_flexion_extension_rep',
    });
    ctx = reducePatientWorkflow(ctx, { type: 'SUBMIT_PRE_PAIN', painRating: 2 });
    ctx = reducePatientWorkflow(ctx, { type: 'TRACKING_STATUS_UPDATED', ready: true });
    ctx = reducePatientWorkflow(ctx, { type: 'START_EXERCISE' });

    // Tracking interrupted -> TRACKING_DEGRADED, cannot resume while ready=false
    ctx = reducePatientWorkflow(ctx, { type: 'TRACKING_INTERRUPTED' });
    expect(ctx.state).toBe('TRACKING_DEGRADED');
    expect(ctx.trackingReady).toBe(false);
    expect(reducePatientWorkflow(ctx, { type: 'RESUME_EXERCISE' }).state).toBe('TRACKING_DEGRADED');

    // Tracking restored -> stays in TRACKING_DEGRADED with trackingReady=true, then RESUME_EXERCISE enters ACTIVE
    ctx = reducePatientWorkflow(ctx, { type: 'TRACKING_STATUS_UPDATED', ready: true });
    expect(ctx.state).toBe('TRACKING_DEGRADED');
    expect(ctx.trackingReady).toBe(true);
    ctx = reducePatientWorkflow(ctx, { type: 'RESUME_EXERCISE' });
    expect(ctx.state).toBe('ACTIVE');
  });

  it('freezes final result on STOP_SESSION and preserves completed outcome when post-pain exceeds threshold', () => {
    const plan = createDemoPatientPlan({ painStopThreshold: 7 });
    let ctx = createInitialPatientWorkflow('en');
    ctx = reducePatientWorkflow(ctx, { type: 'SELECT_LANGUAGE', language: 'en', nextState: 'CONSENT' });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SET_CONSENT',
      cameraConsentGranted: true,
      derivedDataConsentGranted: false,
      timestamp: '2026-11-30T00:00:00.000Z',
    });
    ctx = reducePatientWorkflow(ctx, { type: 'PLAN_LOADED', plan });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SELECT_EXERCISE',
      exerciseId: 'elbow_flexion_extension_rep',
    });
    ctx = reducePatientWorkflow(ctx, { type: 'SUBMIT_PRE_PAIN', painRating: 2 });
    ctx = reducePatientWorkflow(ctx, { type: 'TRACKING_STATUS_UPDATED', ready: true });
    ctx = reducePatientWorkflow(ctx, { type: 'START_EXERCISE' });

    const firstResult: TrackingSessionResult = {
      exerciseId: 'elbow_flexion_extension_rep',
      startedAt: '2026-11-30T00:00:00.000Z',
      endedAt: '2026-11-30T00:01:00.000Z',
      repCount: 10,
      holdCompletedMs: 0,
      accuracyPercent: 90,
      correctFrames: 90,
      evaluatedFrames: 100,
      averageFps: 30,
      stopReason: 'completed',
    };

    ctx = reducePatientWorkflow(ctx, { type: 'GOAL_REACHED', result: firstResult });
    expect(ctx.sessionFrozen).toBe(true);

    // Subsequent stop cannot overwrite frozen result
    ctx = reducePatientWorkflow(ctx, {
      type: 'STOP_SESSION',
      stopReason: 'user_stopped',
      result: { ...firstResult, repCount: 1, stopReason: 'user_stopped' },
    });
    expect(ctx.trackingResult?.repCount).toBe(10);
    expect(ctx.stopReason).toBe('completed');

    ctx = reducePatientWorkflow(ctx, { type: 'PROCEED_TO_POST_CHECK' });
    ctx = reducePatientWorkflow(ctx, {
      type: 'SUBMIT_POST_PAIN',
      painRating: 8,
      sessionId: 'summary-1',
    });

    expect(ctx.state).toBe('SUMMARY');
    expect(ctx.painAlert).toBe(true);
    expect(ctx.sessionRecord?.stopReason).toBe('completed');
    expect(ctx.saveStatus).toBe('skipped_no_consent');
    expect(reducePatientWorkflow(ctx, { type: 'MARK_SAVE_STARTED' }).saveStatus).toBe('skipped_no_consent');
  });
});

describe('PatientVoiceCoach (PRD Section 7.2)', () => {
  const originalSpeechSynthesis = window.speechSynthesis;
  const originalUtterance = globalThis.SpeechSynthesisUtterance;
  const originalLocalStorage = window.localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key) => store.get(key) ?? null,
      key: (index) => Array.from(store.keys())[index] ?? null,
      removeItem: (key) => {
        store.delete(key);
      },
      setItem: (key, value) => {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      value: originalSpeechSynthesis,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: originalUtterance,
      configurable: true,
      writable: true,
    });
  });

  it('reports unavailable Hindi voice honestly and cancels/throttles English speech', () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    const voices = [{ name: 'English US', lang: 'en-US' } as SpeechSynthesisVoice];

    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices,
        speak: speakMock,
        cancel: cancelMock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
      writable: true,
    });

    class MockUtterance {
      public text: string;
      public voice: SpeechSynthesisVoice | null = null;
      public lang = '';
      public rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: MockUtterance,
      configurable: true,
      writable: true,
    });

    const coach = new PatientVoiceCoach({
      language: 'en',
      minIntervalMs: DEFAULT_VOICE_MIN_INTERVAL_MS,
    });

    expect(coach.getAvailability().englishVoiceAvailable).toBe(true);
    expect(coach.getAvailability().hindiVoiceAvailable).toBe(false);

    // Rate-limiting: first speaks, second within cooldown is skipped
    expect(coach.speak('Move slowly.', { code: 'MOVE_TOWARD_TARGET', nowMs: 1000 })).toBe(true);
    expect(coach.speak('Move slowly.', { code: 'MOVE_TOWARD_TARGET', nowMs: 2000 })).toBe(false);
    expect(speakMock).toHaveBeenCalledTimes(1);

    // Force replay speaks immediately
    expect(coach.speak('Move slowly.', { code: 'MOVE_TOWARD_TARGET', forceReplay: true, nowMs: 2100 })).toBe(true);
    expect(speakMock).toHaveBeenCalledTimes(2);

    // Switching to Hindi cancels queue and reports Hindi voice unavailable without speaking
    coach.setLanguage('hi');
    expect(cancelMock).toHaveBeenCalled();
    expect(coach.speak('धीरे-धीरे बढ़ें', { code: 'MOVE_TOWARD_TARGET', nowMs: 9000 })).toBe(false);
    expect(speakMock).toHaveBeenCalledTimes(2);

    // Mute preference persists locally and cancels active speech
    coach.setMuted(true);
    expect(window.localStorage.getItem(VOICE_MUTE_STORAGE_KEY)).toBe('true');
    coach.dispose();
  });
});
