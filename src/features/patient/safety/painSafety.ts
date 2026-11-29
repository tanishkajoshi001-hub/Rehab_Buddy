/**
 * @fileoverview Patient Pain Rating Validation & Configurable Stop-Threshold Safety Gate.
 * Reference: RehabBuddy Person 4 PRD (Screens P04/P08, Sections 5.2 & 5.3).
 *
 * Safety rules:
 * - Never hardcode a hidden clinical pain threshold. Always evaluate against the
 *   active plan's configured `painStopThreshold`.
 * - If `painStopThreshold` is missing or invalid, fail safely and block session start.
 * - Ratings must be integers on the inclusive 0–10 Visual Analog Scale (VAS).
 */

import type { PainRating } from '../../../shared/contracts';

export const PAIN_RATING_MIN = 0;
export const PAIN_RATING_MAX = 10;

export type PainCheckFailureReason =
  | 'PAIN_RATING_REQUIRED'
  | 'INVALID_PAIN_RATING'
  | 'MISSING_OR_INVALID_THRESHOLD'
  | 'PAIN_THRESHOLD_REACHED';

export interface PainThresholdEvaluation {
  allowedToProceed: boolean;
  thresholdExceeded: boolean;
  shouldContactDoctor: boolean;
  painRating: PainRating | null;
  painStopThreshold: number | null;
  failureReason: PainCheckFailureReason | null;
  stopReason: string | null;
}

/** Checks that a pain score is an integer within the inclusive 0–10 scale. */
export function isValidPainRating(value: unknown): value is PainRating {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= PAIN_RATING_MIN &&
    value <= PAIN_RATING_MAX
  );
}

/** Checks that a configured painStopThreshold is a finite number within [0, 10]. */
export function isValidPainStopThreshold(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= PAIN_RATING_MIN &&
    value <= PAIN_RATING_MAX
  );
}

function evaluatePainInternal(
  painRating: unknown,
  painStopThreshold: unknown,
  isPreSession: boolean
): PainThresholdEvaluation {
  if (painRating === null || painRating === undefined) {
    return {
      allowedToProceed: false,
      thresholdExceeded: false,
      shouldContactDoctor: false,
      painRating: null,
      painStopThreshold: isValidPainStopThreshold(painStopThreshold) ? painStopThreshold : null,
      failureReason: 'PAIN_RATING_REQUIRED',
      stopReason: null,
    };
  }

  if (!isValidPainRating(painRating)) {
    return {
      allowedToProceed: false,
      thresholdExceeded: false,
      shouldContactDoctor: false,
      painRating: null,
      painStopThreshold: isValidPainStopThreshold(painStopThreshold) ? painStopThreshold : null,
      failureReason: 'INVALID_PAIN_RATING',
      stopReason: null,
    };
  }

  if (!isValidPainStopThreshold(painStopThreshold)) {
    // Fail safely when config threshold is absent or invalid (PRD Section 5.3).
    return {
      allowedToProceed: !isPreSession,
      thresholdExceeded: false,
      shouldContactDoctor: false,
      painRating,
      painStopThreshold: null,
      failureReason: 'MISSING_OR_INVALID_THRESHOLD',
      stopReason: isPreSession ? 'invalid_pain_threshold' : null,
    };
  }

  if (painRating >= painStopThreshold) {
    return {
      allowedToProceed: false,
      thresholdExceeded: true,
      shouldContactDoctor: true,
      painRating,
      painStopThreshold,
      failureReason: 'PAIN_THRESHOLD_REACHED',
      stopReason: 'pain_threshold_reached',
    };
  }

  return {
    allowedToProceed: true,
    thresholdExceeded: false,
    shouldContactDoctor: false,
    painRating,
    painStopThreshold,
    failureReason: null,
    stopReason: null,
  };
}

/**
 * Evaluates pre-session pain against the configured `painStopThreshold`.
 * Blocks session start when rating >= threshold or when threshold is missing/invalid.
 */
export function evaluatePreSessionPain(
  painBefore: unknown,
  painStopThreshold: unknown
): PainThresholdEvaluation {
  return evaluatePainInternal(painBefore, painStopThreshold, true);
}

/**
 * Evaluates post-session pain against the configured `painStopThreshold`.
 * Flags `thresholdExceeded` and `shouldContactDoctor` without rewriting completed exercise outcomes.
 */
export function evaluatePostSessionPain(
  painAfter: unknown,
  painStopThreshold: unknown
): PainThresholdEvaluation {
  return evaluatePainInternal(painAfter, painStopThreshold, false);
}
