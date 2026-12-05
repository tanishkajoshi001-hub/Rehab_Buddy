import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { PoseTrackingSurface } from '../features/rehab-tracking/components/PoseTrackingSurface';
import { backendClient } from '../shared/adapters/backendClient';
import { ELBOW_FLEXION_EXTENSION_REP } from '../features/rehab-tracking/config/exercises';

describe('PoseTrackingSurface Canvas Resizing, Mirroring & Backend Controller Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockBackendTracking() {
    vi.spyOn(backendClient, 'startTrackingSession').mockResolvedValue({
      sessionId: 'trk-test-001',
      exercise: ELBOW_FLEXION_EXTENSION_REP,
      snapshot: {
        status: 'ready',
        updatedAt: Date.now(),
        formStatus: 'not_evaluated',
        phase: 'waiting',
        angleDeg: null,
        repCount: 0,
        repGoal: 10,
        holdElapsedMs: 0,
        holdGoalMs: null,
        holdComplete: false,
        feedbackCode: 'MOVE_TOWARD_TARGET',
        confidence: null,
        fps: 0,
        missingLandmarks: [],
        errorCode: null,
      },
    });
    vi.spyOn(backendClient, 'stopTrackingSession').mockResolvedValue({
      exerciseId: ELBOW_FLEXION_EXTENSION_REP.id,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      repCount: 0,
      holdCompletedMs: 0,
      accuracyPercent: null,
      correctFrames: 0,
      evaluatedFrames: 0,
      averageFps: null,
      stopReason: 'user_stopped',
    });
  }

  it('toggles mirror reflection class and data attribute without affecting tracking', async () => {
    mockBackendTracking();
    const mockStream = {} as MediaStream;

    await act(async () => {
      render(
        <PoseTrackingSurface
          stream={mockStream}
          cameraState="active"
          isMirrored={true}
        />
      );
    });

    const surface = screen.getByTestId('pose-tracking-surface');
    const video = screen.getByLabelText('Real-time rehabilitation video stream');

    expect(surface).toHaveAttribute('data-mirrored', 'true');
    expect(video.className).toContain('scale-x-[-1]');

    const toggleMirrorBtn = screen.getByRole('button', { name: 'Toggle camera mirroring' });
    fireEvent.click(toggleMirrorBtn);

    expect(surface).toHaveAttribute('data-mirrored', 'false');
    expect(video.className).not.toContain('scale-x-[-1]');
  });

  it('initializes backend tracking session when camera stream is active', async () => {
    mockBackendTracking();
    const mockStream = {} as MediaStream;

    await act(async () => {
      render(
        <PoseTrackingSurface
          stream={mockStream}
          cameraState="active"
          definition={ELBOW_FLEXION_EXTENSION_REP}
        />
      );
    });

    expect(backendClient.startTrackingSession).toHaveBeenCalledWith(ELBOW_FLEXION_EXTENSION_REP);
  });
});
