import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Video } from 'lucide-react';
import { resolveExerciseVideo } from '../config/exerciseVideos';

export interface ExerciseReferenceVideoCardProps {
  exerciseId: string;
  exerciseName?: string;
  demoAssetPath?: string | null;
  repGoal?: number | null;
  holdSeconds?: number | null;
}

export const ExerciseReferenceVideoCard: React.FC<ExerciseReferenceVideoCardProps> = ({
  exerciseId,
  exerciseName,
  demoAssetPath,
  repGoal,
  holdSeconds,
}) => {
  const entry = resolveExerciseVideo(exerciseId, demoAssetPath, exerciseName);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setVideoFailed(false);
      setIsPlaying(true);
    });
    return () => cancelAnimationFrame(id);
  }, [entry.videoUrl]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div
      className="h-full flex flex-col rounded-2xl bg-white border border-[#E5EAE7] overflow-hidden shadow-sm"
      data-testid="exercise-reference-video-card"
    >
      <div className="px-4 py-2.5 border-b border-[#E5EAE7] flex items-center justify-between gap-2 bg-[#F7F9F8]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Video className="w-3.5 h-3.5 text-[#146C43] shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold text-[#111C16] truncate">Reference Demo</span>
        </div>
        {!videoFailed && (
          <button
            type="button"
            onClick={togglePlay}
            className="p-1 rounded hover:bg-[#E5EAE7] text-[#146C43]"
            aria-label={isPlaying ? 'Pause reference video' : 'Play reference video'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      <div className="relative flex-1 min-h-[200px] bg-[#111C16] flex items-center justify-center overflow-hidden">
        {!videoFailed ? (
          <video
            ref={videoRef}
            key={entry.videoUrl}
            src={entry.videoUrl}
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
            aria-label={`${entry.title} demonstration video`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2">
            <img
              src={entry.fallbackAssetUrl}
              alt={`${entry.title} guide`}
              className="max-h-36 object-contain opacity-90"
            />
            <span className="text-[11px] text-[#A7B8AE]">
              Add <code>{entry.videoUrl}</code>
            </span>
          </div>
        )}
      </div>

      <div className="p-3.5 space-y-1 bg-white">
        <div className="text-xs font-bold text-[#111C16] truncate">{entry.title}</div>
        <p className="text-[11px] text-[#6B7280] leading-snug">{entry.cueSummary}</p>
        {(repGoal || holdSeconds) && (
          <div className="pt-1 text-[11px] font-semibold text-[#146C43]">
            Target: {holdSeconds ? `Hold ${holdSeconds}s` : `${repGoal} reps`}
          </div>
        )}
      </div>
    </div>
  );
};
