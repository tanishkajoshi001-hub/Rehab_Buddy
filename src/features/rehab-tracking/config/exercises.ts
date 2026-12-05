/**
 * @fileoverview Configuration-Driven Exercise Definitions.
 *
 * MEDICAL SAFETY NOTICE:
 * The angles, hold times, and rep targets defined here (e.g., 160° start, 60° target,
 * 10° tolerance, 3-second hold, 10 reps) are illustrative engineering placeholders for
 * technology verification. They are explicitly marked as "demo_unvalidated".
 * They DO NOT constitute medically approved or clinician-prescribed rehabilitation protocols.
 */

import { BodyRegion, ExerciseAngleConfig, ExerciseDefinition } from '../types';
import { POSE_LANDMARKS } from '../../../types/pose';

const SUPPORTED_LANDMARK_NAMES = new Set<string>([
  ...Object.keys(POSE_LANDMARKS),
  'shoulder',
  'elbow',
  'wrist',
  'hip',
  'knee',
  'ankle',
]);

/**
 * 1. Elbow Flexion & Extension (Repetition Mode)
 * Tracks full cyclic movement: Start position (extension) -> Bending to target (flexion) -> Return to start.
 */
export const ELBOW_FLEXION_EXTENSION_REP: ExerciseDefinition = {
  id: 'elbow_flexion_extension_rep',
  name: 'Elbow Flexion-Extension (Rep Mode)',
  bodyRegion: 'upper_limb',
  side: 'left',
  mode: 'rep',
  angle: {
    proximal: 'LEFT_SHOULDER',
    vertex: 'LEFT_ELBOW',
    distal: 'LEFT_WRIST',
    startRangeDeg: [145, 180], // Starting extended arm position (~160°)
    targetRangeDeg: [50, 75],   // Target inflection flexion (~60°)
    toleranceDeg: 10,
  },
  repGoal: 10,
  holdSeconds: null,
  minLandmarkVisibility: 0.65,
  targetEntryDwellMs: 200,      // Anti-jitter dwell threshold
  maxTrackingGapMs: 1000,       // Max permissible tracking occlusion before pause
  clinicianReviewStatus: 'demo_unvalidated',
};

/**
 * 2. Elbow Isometric Hold (Hold Mode)
 * Measures sustained duration maintaining the target angle posture.
 */
export const ELBOW_ISOMETRIC_HOLD: ExerciseDefinition = {
  id: 'elbow_isometric_hold',
  name: 'Elbow Isometric Hold (Hold Mode)',
  bodyRegion: 'upper_limb',
  side: 'left',
  mode: 'hold',
  angle: {
    proximal: 'LEFT_SHOULDER',
    vertex: 'LEFT_ELBOW',
    distal: 'LEFT_WRIST',
    startRangeDeg: [145, 180],
    targetRangeDeg: [50, 70],   // Sustained 60° target posture
    toleranceDeg: 10,
  },
  repGoal: null,
  holdSeconds: 3,               // 3-second sustained hold goal
  minLandmarkVisibility: 0.65,
  targetEntryDwellMs: 150,
  maxTrackingGapMs: 1000,
  clinicianReviewStatus: 'demo_unvalidated',
};

/**
 * 3. Elbow Gentle Flexion (Low-ROM Demo Repetition Mode)
 * Config-driven demo using shoulder-elbow-wrist triplet (160° -> 90° -> 160°),
 * keeping the entire 3-exercise MVP catalog scoped to Elbow & Forearm rehabilitation.
 */
export const ELBOW_GENTLE_FLEXION_REP: ExerciseDefinition = {
  id: 'elbow_gentle_flexion_rep',
  name: 'Elbow Gentle Flexion (Low-ROM Demo)',
  bodyRegion: 'upper_limb',
  side: 'left',
  mode: 'rep',
  angle: {
    proximal: 'LEFT_SHOULDER',
    vertex: 'LEFT_ELBOW',
    distal: 'LEFT_WRIST',
    startRangeDeg: [145, 180],
    targetRangeDeg: [80, 105],
    toleranceDeg: 10,
  },
  repGoal: 8,
  holdSeconds: null,
  minLandmarkVisibility: 0.65,
  targetEntryDwellMs: 200,
  maxTrackingGapMs: 1000,
  clinicianReviewStatus: 'demo_unvalidated',
};

/**
 * Exercise Catalog Registry.
 * Configuration-driven: adding new exercises does NOT require modifying evaluator code.
 */
export const DEMO_EXERCISES: Record<string, ExerciseDefinition> = {
  elbow_flexion_extension_rep: ELBOW_FLEXION_EXTENSION_REP,
  elbow_isometric_hold: ELBOW_ISOMETRIC_HOLD,
  elbow_gentle_flexion_rep: ELBOW_GENTLE_FLEXION_REP,
};

export const EXERCISE_CATALOG: ExerciseDefinition[] = Object.values(DEMO_EXERCISES);

export function getExerciseDefinition(id: string): ExerciseDefinition | undefined {
  return DEMO_EXERCISES[id];
}

export function getAllExerciseDefinitions(): ExerciseDefinition[] {
  return Object.values(DEMO_EXERCISES);
}

export function inferBodyRegion(_name: string, _bodyPart = ''): BodyRegion {
  return 'upper_limb';
}

export function inferExerciseAngleConfig(
  name: string,
  bodyPart = '',
  side: 'left' | 'right' = 'left'
): ExerciseAngleConfig {
  const text = `${name} ${bodyPart}`.toLowerCase();
  const resolvedSide = side === 'right' || text.includes('right') ? 'right' : 'left';
  const p = resolvedSide === 'right' ? 'RIGHT_' : 'LEFT_';

  if (text.includes('pendulum')) {
    return {
      proximal: `${p}HIP`,
      vertex: `${p}SHOULDER`,
      distal: `${p}WRIST`,
      startRangeDeg: [0, 18],
      targetRangeDeg: [22, 55],
      toleranceDeg: 10,
    };
  }

  if (text.includes('external rotation') || text.includes('internal rotation')) {
    return {
      proximal: `${p}SHOULDER`,
      vertex: `${p}ELBOW`,
      distal: `${p}WRIST`,
      startRangeDeg: [60, 95],
      targetRangeDeg: [115, 160],
      toleranceDeg: 12,
    };
  }

  if (
    text.includes('shoulder') ||
    text.includes('abduction') ||
    text.includes('overhead') ||
    text.includes('arm raise')
  ) {
    return {
      proximal: `${p}HIP`,
      vertex: `${p}SHOULDER`,
      distal: `${p}ELBOW`,
      startRangeDeg: [0, 35],
      targetRangeDeg: [75, 125],
      toleranceDeg: 15,
    };
  }

  if (/(straight leg|hip flexion|leg raise|hip)/.test(text)) {
    return {
      proximal: `${p}SHOULDER`,
      vertex: `${p}HIP`,
      distal: `${p}KNEE`,
      startRangeDeg: [155, 180],
      targetRangeDeg: [95, 135],
      toleranceDeg: 12,
    };
  }

  if (/(knee|squat|lunge|quad)/.test(text)) {
    return {
      proximal: `${p}HIP`,
      vertex: `${p}KNEE`,
      distal: `${p}ANKLE`,
      startRangeDeg: [155, 180],
      targetRangeDeg: [70, 115],
      toleranceDeg: 12,
    };
  }

  if (/(ankle|calf|dorsiflexion|foot)/.test(text)) {
    return {
      proximal: `${p}KNEE`,
      vertex: `${p}ANKLE`,
      distal: `${p}FOOT_INDEX`,
      startRangeDeg: [105, 135],
      targetRangeDeg: [70, 92],
      toleranceDeg: 10,
    };
  }

  if (/(wrist|hand)/.test(text)) {
    return {
      proximal: `${p}ELBOW`,
      vertex: `${p}WRIST`,
      distal: `${p}INDEX`,
      startRangeDeg: [155, 180],
      targetRangeDeg: [110, 145],
      toleranceDeg: 12,
    };
  }

  if (text.includes('gentle') || text.includes('low-rom') || text.includes('low rom')) {
    return {
      ...ELBOW_GENTLE_FLEXION_REP.angle,
      proximal: `${p}SHOULDER`,
      vertex: `${p}ELBOW`,
      distal: `${p}WRIST`,
    };
  }

  return {
    ...ELBOW_FLEXION_EXTENSION_REP.angle,
    proximal: `${p}SHOULDER`,
    vertex: `${p}ELBOW`,
    distal: `${p}WRIST`,
  };
}

/**
 * Validates that an ExerciseDefinition contains all required non-empty fields and sensible bounds.
 */
export function validateExerciseDefinition(def: ExerciseDefinition): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!def.id) errors.push('Missing exercise ID');
  if (!def.name) errors.push('Missing exercise name');
  if (def.mode !== 'rep' && def.mode !== 'hold') errors.push('Invalid mode (must be "rep" or "hold")');
  if (!def.angle) {
    errors.push('Missing angle configuration');
  } else {
    if (!def.angle.proximal || !def.angle.vertex || !def.angle.distal) {
      errors.push('Angle must specify proximal, vertex, and distal landmark names');
    } else {
      for (const [role, name] of [
        ['proximal', def.angle.proximal],
        ['vertex', def.angle.vertex],
        ['distal', def.angle.distal],
      ] as const) {
        if (!SUPPORTED_LANDMARK_NAMES.has(name)) {
          errors.push(`Unsupported ${role} landmark: "${name}"`);
        }
      }
    }
    const [sMin, sMax] = def.angle.startRangeDeg;
    const [tMin, tMax] = def.angle.targetRangeDeg;
    if (!Number.isFinite(sMin) || !Number.isFinite(sMax) || sMin < 0 || sMax > 180) {
      errors.push('startRangeDeg values must be finite numbers within [0, 180]');
    }
    if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMin < 0 || tMax > 180) {
      errors.push('targetRangeDeg values must be finite numbers within [0, 180]');
    }
    if (sMin > sMax) {
      errors.push('startRangeDeg min cannot exceed max');
    }
    if (tMin > tMax) {
      errors.push('targetRangeDeg min cannot exceed max');
    }
    if (!Number.isFinite(def.angle.toleranceDeg) || def.angle.toleranceDeg < 0) {
      errors.push('toleranceDeg must be non-negative');
    }
  }

  if (def.targetEntryDwellMs < 0 || !Number.isFinite(def.targetEntryDwellMs)) {
    errors.push('targetEntryDwellMs must be non-negative');
  }
  if (def.maxTrackingGapMs < 0 || !Number.isFinite(def.maxTrackingGapMs)) {
    errors.push('maxTrackingGapMs must be non-negative');
  }

  if (def.mode === 'rep' && (def.repGoal === null || def.repGoal <= 0)) {
    errors.push('Repetition mode must define a positive repGoal');
  }

  if (def.mode === 'hold' && (def.holdSeconds === null || def.holdSeconds <= 0)) {
    errors.push('Hold mode must define a positive holdSeconds target');
  }

  if (def.minLandmarkVisibility <= 0 || def.minLandmarkVisibility > 1.0) {
    errors.push('minLandmarkVisibility must be within (0, 1]');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
