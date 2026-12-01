/**
 * @fileoverview Pure Patient Session Workflow State Machine & Safety Invariants.
 * Reference: RehabBuddy Person 4 PRD (Sections 5.1, 5.2, 5.3, and 6.3).
 *
 * Design rules:
 * - Framework-agnostic pure reducer so transitions and safety invariants are
 *   deterministically verifiable without React, camera hardware, or Supabase.
 * - Never counts reps locally or mutates assigned exercise thresholds/goals.
 * - Enforces all Section 5.2 safety invariants before entering ACTIVE or saving.
 */

import type {
  IsoTimestamp,
  PainRating,
  PatientExerciseAssignment,
  PatientPlan,
  PatientSessionRecord,
  SupportedLanguage,
  TrackingSessionResult,
} from '../../../shared/contracts';
import {
  evaluatePostSessionPain,
  evaluatePreSessionPain,
  isValidPainRating,
  type PainThresholdEvaluation,
} from '../safety/painSafety';
import { mapTrackingResultToSessionRecord } from '../mappers/sessionRecordMapper';

export type PatientWorkflowState =
  | 'LANGUAGE'
  | 'WELCOME'
  | 'CONSENT'
  | 'EXIT'
  | 'PLAN'
  | 'EMPTY_PLAN'
  | 'LOAD_ERROR'
  | 'PRE_CHECK'
  | 'SAFETY_BLOCKED'
  | 'CAMERA_SETUP'
  | 'SETUP_ERROR'
  | 'READY'
  | 'ACTIVE'
  | 'PAUSED'
  | 'TRACKING_DEGRADED'
  | 'GOAL_REACHED'
  | 'STOPPED'
  | 'POST_CHECK'
  | 'SUMMARY'
  | 'PROGRESS';

export type SessionSaveStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'skipped_no_consent'
  | 'error';

export const ALLOWED_PATIENT_TRANSITIONS: Record<
  PatientWorkflowState,
  readonly PatientWorkflowState[]
> = {
  LANGUAGE: ['WELCOME', 'CONSENT'],
  WELCOME: ['CONSENT', 'LANGUAGE'],
  CONSENT: ['PLAN', 'EXIT', 'LANGUAGE'],
  EXIT: ['LANGUAGE', 'WELCOME', 'CONSENT'],
  PLAN: ['PRE_CHECK', 'EMPTY_PLAN', 'LOAD_ERROR', 'PROGRESS', 'LANGUAGE'],
  EMPTY_PLAN: ['PLAN', 'PROGRESS', 'LANGUAGE'],
  LOAD_ERROR: ['PLAN', 'PROGRESS', 'LANGUAGE'],
  PRE_CHECK: ['CAMERA_SETUP', 'SAFETY_BLOCKED', 'PLAN'],
  SAFETY_BLOCKED: ['PLAN', 'PROGRESS', 'LANGUAGE'],
  CAMERA_SETUP: ['READY', 'SETUP_ERROR', 'STOPPED', 'PLAN'],
  SETUP_ERROR: ['CAMERA_SETUP', 'PLAN', 'EXIT'],
  READY: ['ACTIVE', 'STOPPED', 'CAMERA_SETUP', 'SETUP_ERROR'],
  ACTIVE: ['PAUSED', 'TRACKING_DEGRADED', 'GOAL_REACHED', 'STOPPED'],
  PAUSED: ['ACTIVE', 'STOPPED'],
  TRACKING_DEGRADED: ['READY', 'ACTIVE', 'STOPPED'],
  GOAL_REACHED: ['POST_CHECK'],
  STOPPED: ['POST_CHECK'],
  POST_CHECK: ['SUMMARY'],
  SUMMARY: ['PROGRESS', 'PLAN'],
  PROGRESS: ['PLAN', 'SUMMARY', 'LANGUAGE'],
};

export interface PatientWorkflowContext {
  state: PatientWorkflowState;
  language: SupportedLanguage;
  welcomeAcknowledged: boolean;
  cameraConsentGranted: boolean;
  derivedDataConsentGranted: boolean | null;
  derivedDataConsentAt: IsoTimestamp | null;
  plan: PatientPlan | null;
  selectedExercise: PatientExerciseAssignment | null;
  prePainRating: PainRating | null;
  postPainRating: PainRating | null;
  painEvaluation: PainThresholdEvaluation | null;
  painAlert: boolean;
  safetyBlockReason: string | null;
  trackingReady: boolean;
  sessionFrozen: boolean;
  stopReason: string | null;
  trackingResult: TrackingSessionResult | null;
  sessionRecord: PatientSessionRecord | null;
  saveStatus: SessionSaveStatus;
  errorCode: string | null;
}

export type PatientWorkflowEvent =
  | { type: 'SELECT_LANGUAGE'; language: SupportedLanguage; nextState?: 'WELCOME' | 'CONSENT' }
  | { type: 'GO_TO_LANGUAGE' }
  | { type: 'ACKNOWLEDGE_WELCOME' }
  | {
      type: 'SET_CONSENT';
      cameraConsentGranted: boolean;
      derivedDataConsentGranted: boolean;
      timestamp: IsoTimestamp;
    }
  | { type: 'RETURN_TO_CONSENT' }
  | { type: 'EXIT_AT_CONSENT' }
  | { type: 'PLAN_LOADED'; plan: PatientPlan | null }
  | { type: 'PLAN_LOAD_FAILED'; errorCode?: string }
  | { type: 'SELECT_EXERCISE'; exerciseId: string }
  | { type: 'SUBMIT_PRE_PAIN'; painRating: number | null }
  | { type: 'CAMERA_SETUP_FAILED'; errorCode: string }
  | { type: 'RETRY_CAMERA_SETUP' }
  | { type: 'TRACKING_STATUS_UPDATED'; ready: boolean; degraded?: boolean }
  | { type: 'START_EXERCISE' }
  | { type: 'PAUSE_EXERCISE' }
  | { type: 'RESUME_EXERCISE' }
  | { type: 'TRACKING_INTERRUPTED' }
  | { type: 'GOAL_REACHED'; result: TrackingSessionResult }
  | { type: 'STOP_SESSION'; stopReason: string; result?: TrackingSessionResult | null }
  | { type: 'PROCEED_TO_POST_CHECK' }
  | { type: 'SUBMIT_POST_PAIN'; painRating: number; sessionId?: string }
  | { type: 'MARK_SAVE_STARTED' }
  | { type: 'MARK_SAVE_SUCCEEDED' }
  | { type: 'MARK_SAVE_FAILED'; errorCode?: string }
  | { type: 'OPEN_PROGRESS' }
  | { type: 'RETURN_TO_PLAN' }
  | { type: 'OPEN_SUMMARY' };

export function createInitialPatientWorkflow(
  language: SupportedLanguage = 'en'
): PatientWorkflowContext {
  return {
    state: 'LANGUAGE',
    language,
    welcomeAcknowledged: false,
    cameraConsentGranted: false,
    derivedDataConsentGranted: null,
    derivedDataConsentAt: null,
    plan: null,
    selectedExercise: null,
    prePainRating: null,
    postPainRating: null,
    painEvaluation: null,
    painAlert: false,
    safetyBlockReason: null,
    trackingReady: false,
    sessionFrozen: false,
    stopReason: null,
    trackingResult: null,
    sessionRecord: null,
    saveStatus: 'idle',
    errorCode: null,
  };
}

export function canTransition(
  from: PatientWorkflowState,
  to: PatientWorkflowState
): boolean {
  return ALLOWED_PATIENT_TRANSITIONS[from].includes(to);
}

/**
 * Enforces Section 5.2 safety invariants required before entering or resuming ACTIVE:
 * 1. Assigned exercise is selected
 * 2. Pre-session pain is recorded and strictly below configured painStopThreshold
 * 3. Camera privacy consent is granted
 * 4. Derived-data sharing choice has been explicitly recorded (boolean)
 * 5. Tracking controller reports ready
 * 6. Session has not been frozen by a prior stop/completion
 */
export function canEnterActiveSession(ctx: PatientWorkflowContext): boolean {
  if (!ctx.plan || !ctx.selectedExercise) return false;
  if (!ctx.cameraConsentGranted) return false;
  if (ctx.derivedDataConsentGranted === null) return false;
  if (!ctx.trackingReady || ctx.sessionFrozen) return false;

  const painEval = evaluatePreSessionPain(ctx.prePainRating, ctx.plan.painStopThreshold);
  return painEval.allowedToProceed;
}

function resetExerciseSessionFields(ctx: PatientWorkflowContext): PatientWorkflowContext {
  return {
    ...ctx,
    selectedExercise: null,
    prePainRating: null,
    postPainRating: null,
    painEvaluation: null,
    painAlert: false,
    safetyBlockReason: null,
    trackingReady: false,
    sessionFrozen: false,
    stopReason: null,
    trackingResult: null,
    sessionRecord: null,
    saveStatus: 'idle',
    errorCode: null,
  };
}

export function reducePatientWorkflow(
  ctx: PatientWorkflowContext,
  event: PatientWorkflowEvent
): PatientWorkflowContext {
  switch (event.type) {
    case 'SELECT_LANGUAGE': {
      const next: PatientWorkflowContext = {
        ...ctx,
        language: event.language,
      };
      if (ctx.state === 'LANGUAGE' && event.nextState && canTransition(ctx.state, event.nextState)) {
        return { ...next, state: event.nextState };
      }
      return next;
    }

    case 'GO_TO_LANGUAGE': {
      if (!canTransition(ctx.state, 'LANGUAGE')) return ctx;
      return {
        ...ctx,
        state: 'LANGUAGE',
      };
    }

    case 'ACKNOWLEDGE_WELCOME': {
      if (!canTransition(ctx.state, 'CONSENT')) return ctx;
      return {
        ...ctx,
        welcomeAcknowledged: true,
        state: 'CONSENT',
      };
    }

    case 'RETURN_TO_CONSENT': {
      if (!canTransition(ctx.state, 'CONSENT')) return ctx;
      return {
        ...ctx,
        state: 'CONSENT',
      };
    }

    case 'SET_CONSENT': {
      if (ctx.state !== 'CONSENT') return ctx;
      const consentTimestamp = event.timestamp;
      const updated: PatientWorkflowContext = {
        ...ctx,
        cameraConsentGranted: event.cameraConsentGranted,
        derivedDataConsentGranted: event.derivedDataConsentGranted,
        derivedDataConsentAt: event.derivedDataConsentGranted ? consentTimestamp : null,
      };
      if (event.cameraConsentGranted && canTransition('CONSENT', 'PLAN')) {
        return {
          ...updated,
          state: 'PLAN',
          errorCode: null,
        };
      }
      return updated;
    }

    case 'EXIT_AT_CONSENT': {
      if (!canTransition(ctx.state, 'EXIT')) return ctx;
      return {
        ...ctx,
        cameraConsentGranted: false,
        state: 'EXIT',
      };
    }

    case 'PLAN_LOADED': {
      if (ctx.state !== 'PLAN' && ctx.state !== 'EMPTY_PLAN' && ctx.state !== 'LOAD_ERROR') {
        return ctx;
      }
      if (!event.plan || event.plan.assignedExercises.length === 0) {
        return {
          ...resetExerciseSessionFields(ctx),
          plan: event.plan,
          state: 'EMPTY_PLAN',
          errorCode: null,
        };
      }
      return {
        ...resetExerciseSessionFields(ctx),
        plan: event.plan,
        state: 'PLAN',
        errorCode: null,
      };
    }

    case 'PLAN_LOAD_FAILED': {
      if (!canTransition(ctx.state, 'LOAD_ERROR')) return ctx;
      return {
        ...ctx,
        state: 'LOAD_ERROR',
        errorCode: event.errorCode ?? 'PLAN_LOAD_FAILED',
      };
    }

    case 'SELECT_EXERCISE': {
      if (ctx.state !== 'PLAN' || !ctx.plan || !canTransition('PLAN', 'PRE_CHECK')) {
        return ctx;
      }
      const assignment = ctx.plan.assignedExercises.find(
        (item) => item.exerciseId === event.exerciseId
      );
      if (!assignment) {
        return ctx;
      }
      return {
        ...resetExerciseSessionFields(ctx),
        selectedExercise: assignment,
        state: 'PRE_CHECK',
      };
    }

    case 'SUBMIT_PRE_PAIN': {
      if (ctx.state !== 'PRE_CHECK' || !ctx.plan || !ctx.selectedExercise) {
        return ctx;
      }
      const evaluation = evaluatePreSessionPain(
        event.painRating,
        ctx.plan.painStopThreshold
      );

      if (
        evaluation.failureReason === 'PAIN_RATING_REQUIRED' ||
        evaluation.failureReason === 'INVALID_PAIN_RATING'
      ) {
        return {
          ...ctx,
          painEvaluation: evaluation,
          errorCode: evaluation.failureReason,
        };
      }

      if (!evaluation.allowedToProceed) {
        if (!canTransition('PRE_CHECK', 'SAFETY_BLOCKED')) return ctx;
        return {
          ...ctx,
          prePainRating: evaluation.painRating,
          painEvaluation: evaluation,
          painAlert: evaluation.thresholdExceeded,
          safetyBlockReason: evaluation.stopReason,
          stopReason: evaluation.stopReason,
          errorCode: evaluation.failureReason,
          state: 'SAFETY_BLOCKED',
        };
      }

      if (!canTransition('PRE_CHECK', 'CAMERA_SETUP')) return ctx;
      return {
        ...ctx,
        prePainRating: evaluation.painRating,
        painEvaluation: evaluation,
        painAlert: false,
        safetyBlockReason: null,
        trackingReady: false,
        errorCode: null,
        state: 'CAMERA_SETUP',
      };
    }

    case 'CAMERA_SETUP_FAILED': {
      if (!canTransition(ctx.state, 'SETUP_ERROR')) return ctx;
      return {
        ...ctx,
        trackingReady: false,
        errorCode: event.errorCode,
        state: 'SETUP_ERROR',
      };
    }

    case 'RETRY_CAMERA_SETUP': {
      if (ctx.state !== 'SETUP_ERROR' || !canTransition('SETUP_ERROR', 'CAMERA_SETUP')) {
        return ctx;
      }
      return {
        ...ctx,
        trackingReady: false,
        errorCode: null,
        state: 'CAMERA_SETUP',
      };
    }

    case 'TRACKING_STATUS_UPDATED': {
      if (ctx.sessionFrozen) return ctx;

      if (ctx.state === 'CAMERA_SETUP' && event.ready && canTransition('CAMERA_SETUP', 'READY')) {
        return {
          ...ctx,
          trackingReady: true,
          errorCode: null,
          state: 'READY',
        };
      }

      if (ctx.state === 'TRACKING_DEGRADED') {
        return {
          ...ctx,
          trackingReady: event.ready,
          errorCode: event.ready ? null : ctx.errorCode,
        };
      }

      if (ctx.state === 'READY' && (event.degraded || !event.ready) && canTransition('READY', 'CAMERA_SETUP')) {
        return {
          ...ctx,
          trackingReady: false,
          state: 'CAMERA_SETUP',
        };
      }

      if (ctx.state === 'ACTIVE' && event.degraded && canTransition('ACTIVE', 'TRACKING_DEGRADED')) {
        return {
          ...ctx,
          trackingReady: false,
          state: 'TRACKING_DEGRADED',
        };
      }

      return {
        ...ctx,
        trackingReady: event.ready,
      };
    }

    case 'START_EXERCISE':
    case 'RESUME_EXERCISE': {
      if (!canTransition(ctx.state, 'ACTIVE') || !canEnterActiveSession(ctx)) {
        return ctx;
      }
      return {
        ...ctx,
        errorCode: null,
        state: 'ACTIVE',
      };
    }

    case 'PAUSE_EXERCISE': {
      if (!canTransition(ctx.state, 'PAUSED')) return ctx;
      return {
        ...ctx,
        state: 'PAUSED',
      };
    }

    case 'TRACKING_INTERRUPTED': {
      if (!canTransition(ctx.state, 'TRACKING_DEGRADED')) return ctx;
      return {
        ...ctx,
        trackingReady: false,
        state: 'TRACKING_DEGRADED',
      };
    }

    case 'GOAL_REACHED': {
      if (ctx.sessionFrozen || !canTransition(ctx.state, 'GOAL_REACHED')) {
        return ctx;
      }
      return {
        ...ctx,
        sessionFrozen: true,
        stopReason: event.result.stopReason,
        trackingResult: event.result,
        state: 'GOAL_REACHED',
      };
    }

    case 'STOP_SESSION': {
      if (ctx.sessionFrozen || !canTransition(ctx.state, 'STOPPED')) {
        return ctx;
      }
      return {
        ...ctx,
        sessionFrozen: true,
        stopReason: event.stopReason,
        trackingResult: event.result ?? ctx.trackingResult,
        state: 'STOPPED',
      };
    }

    case 'PROCEED_TO_POST_CHECK': {
      if (!canTransition(ctx.state, 'POST_CHECK')) return ctx;
      return {
        ...ctx,
        state: 'POST_CHECK',
      };
    }

    case 'SUBMIT_POST_PAIN': {
      if (ctx.state !== 'POST_CHECK' || !canTransition('POST_CHECK', 'SUMMARY')) {
        return ctx;
      }
      if (!isValidPainRating(event.painRating)) {
        return {
          ...ctx,
          errorCode: 'INVALID_PAIN_RATING',
        };
      }

      const postEval = evaluatePostSessionPain(
        event.painRating,
        ctx.plan?.painStopThreshold
      );
      const painAlert = ctx.painAlert || postEval.thresholdExceeded;

      let sessionRecord: PatientSessionRecord | null = ctx.sessionRecord;
      if (ctx.plan && ctx.selectedExercise && ctx.trackingResult && ctx.prePainRating !== null) {
        const stopReasonOverride =
          ctx.stopReason && ctx.stopReason !== ctx.trackingResult.stopReason
            ? ctx.stopReason
            : null;
        sessionRecord = mapTrackingResultToSessionRecord({
          id: event.sessionId,
          plan: ctx.plan,
          assignment: ctx.selectedExercise,
          result: ctx.trackingResult,
          painBefore: ctx.prePainRating,
          painAfter: event.painRating,
          derivedDataConsentGranted: Boolean(ctx.derivedDataConsentGranted),
          derivedDataConsentAt: ctx.derivedDataConsentAt,
          stopReasonOverride,
        });
      }

      const nextSaveStatus: SessionSaveStatus =
        ctx.derivedDataConsentGranted === true && sessionRecord !== null
          ? 'idle'
          : 'skipped_no_consent';

      return {
        ...ctx,
        postPainRating: event.painRating,
        painEvaluation: postEval,
        painAlert,
        sessionRecord,
        saveStatus: nextSaveStatus,
        errorCode: null,
        state: 'SUMMARY',
      };
    }

    case 'MARK_SAVE_STARTED': {
      if (ctx.state !== 'SUMMARY') return ctx;
      if (ctx.derivedDataConsentGranted !== true || !ctx.sessionRecord) {
        return {
          ...ctx,
          saveStatus: 'skipped_no_consent',
        };
      }
      if (ctx.saveStatus === 'saving' || ctx.saveStatus === 'saved') {
        return ctx;
      }
      return {
        ...ctx,
        saveStatus: 'saving',
        errorCode: null,
      };
    }

    case 'MARK_SAVE_SUCCEEDED': {
      if (ctx.state !== 'SUMMARY' || ctx.saveStatus === 'saved') {
        return ctx;
      }
      return {
        ...ctx,
        saveStatus: 'saved',
        errorCode: null,
      };
    }

    case 'MARK_SAVE_FAILED': {
      if (ctx.state !== 'SUMMARY' || ctx.saveStatus === 'saved') {
        return ctx;
      }
      return {
        ...ctx,
        saveStatus: 'error',
        errorCode: event.errorCode ?? 'SAVE_SESSION_FAILED',
      };
    }

    case 'OPEN_PROGRESS': {
      if (!canTransition(ctx.state, 'PROGRESS')) return ctx;
      return {
        ...ctx,
        state: 'PROGRESS',
      };
    }

    case 'RETURN_TO_PLAN': {
      if (!canTransition(ctx.state, 'PLAN')) return ctx;
      return {
        ...resetExerciseSessionFields(ctx),
        state: 'PLAN',
      };
    }

    case 'OPEN_SUMMARY': {
      if (!canTransition(ctx.state, 'SUMMARY') || !ctx.sessionRecord) {
        return ctx;
      }
      return {
        ...ctx,
        state: 'SUMMARY',
      };
    }

    default:
      return ctx;
  }
}
