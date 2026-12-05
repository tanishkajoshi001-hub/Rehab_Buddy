import { getApiBaseUrl } from '../../../shared/adapters/backendClient';

export interface ExerciseVideoEntry {
  exerciseId: string;
  title: string;
  videoUrl: string;
  fallbackAssetUrl: string;
  cueSummary: string;
}

function toAbsoluteBackendMediaUrl(assetPath: string): string {
  if (assetPath.startsWith('/api/')) {
    const apiOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');
    return `${apiOrigin}${assetPath}`;
  }
  return assetPath;
}

/**
 * Registry of reference demonstration videos for allotted exercises.
 * Drop your .mp4 files in `Rehab_Buddy/public/videos/exercises/` using these filenames
 * (or assign a custom `demoAssetPath` on the patient's plan from the backend).
 */
export const EXERCISE_VIDEO_REGISTRY: Record<string, ExerciseVideoEntry> = {
  elbow_flexion_extension_rep: {
    exerciseId: 'elbow_flexion_extension_rep',
    title: 'Elbow Flexion & Extension',
    videoUrl: '/videos/exercises/elbow_flexion_extension_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Bend elbow smoothly to target angle, then return to start.',
  },
  elbow_isometric_hold: {
    exerciseId: 'elbow_isometric_hold',
    title: 'Elbow Isometric Hold',
    videoUrl: '/videos/exercises/elbow_isometric_hold.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-isometric-hold.svg',
    cueSummary: 'Hold steady at the target elbow angle without moving.',
  },
  elbow_gentle_flexion_rep: {
    exerciseId: 'elbow_gentle_flexion_rep',
    title: 'Gentle Elbow Flexion (Low ROM)',
    videoUrl: '/videos/exercises/elbow_gentle_flexion_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Gentle, low-range elbow bend within comfortable limits.',
  },
  shoulder_flexion_rep: {
    exerciseId: 'shoulder_flexion_rep',
    title: 'Shoulder Forward Raise',
    videoUrl: '/videos/exercises/shoulder_flexion_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Raise arm forward slowly with shoulder relaxed.',
  },
  shoulder_abduction_rep: {
    exerciseId: 'shoulder_abduction_rep',
    title: 'Shoulder Side Raise',
    videoUrl: '/videos/exercises/shoulder_abduction_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Lift arm out to the side slowly and lower with control.',
  },
  hip_flexion_rep: {
    exerciseId: 'hip_flexion_rep',
    title: 'Hip Flexion',
    videoUrl: '/videos/exercises/hip_flexion_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Lift knee gently toward chest within comfortable range.',
  },
  hip_abduction_rep: {
    exerciseId: 'hip_abduction_rep',
    title: 'Hip Side Raise',
    videoUrl: '/videos/exercises/hip_abduction_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-isometric-hold.svg',
    cueSummary: 'Move leg out to the side smoothly while keeping torso upright.',
  },
  knee_extension_rep: {
    exerciseId: 'knee_extension_rep',
    title: 'Seated Knee Extension',
    videoUrl: '/videos/exercises/knee_extension_rep.mp4',
    fallbackAssetUrl: '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Straighten knee slowly, pause, and lower gently.',
  },
};

export function resolveExerciseVideo(
  exerciseId: string,
  assignedDemoAssetPath?: string | null,
  displayName?: string
): ExerciseVideoEntry {
  const registered = EXERCISE_VIDEO_REGISTRY[exerciseId];
  const isVideoAsset = Boolean(
    assignedDemoAssetPath &&
      (/\.(mp4|webm|mov|m4v)($|\?)/i.test(assignedDemoAssetPath) ||
        assignedDemoAssetPath.includes('/exercises/videos/'))
  );
  const resolvedVideoUrl =
    isVideoAsset && assignedDemoAssetPath ? toAbsoluteBackendMediaUrl(assignedDemoAssetPath) : null;

  if (registered) {
    return {
      ...registered,
      title: displayName || registered.title,
      videoUrl: resolvedVideoUrl ?? registered.videoUrl,
    };
  }

  return {
    exerciseId,
    title: displayName || exerciseId.replace(/_/g, ' '),
    videoUrl: resolvedVideoUrl ?? `/videos/exercises/${exerciseId}.mp4`,
    fallbackAssetUrl:
      assignedDemoAssetPath && !isVideoAsset
        ? assignedDemoAssetPath
        : '/demo-exercises/elbow-flexion-extension.svg',
    cueSummary: 'Follow the guided form and stop if pain increases.',
  };
}
