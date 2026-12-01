import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AppProviders } from '../../../app/providers/AppProviders';
import { PatientExperiencePage } from '../PatientExperiencePage';
import { MockPatientDataPort } from '../demo/mockPatientDataPort';
import type {
  ExerciseDefinition,
  RehabTrackingController,
  TrackingSessionResult,
  TrackingSnapshot,
} from '../../../shared/contracts';
import * as RehabTrackingModule from '../../rehab-tracking';

describe('PatientExperiencePage Live Camera & P05->P06 Controller Media Re-attach', () => {
  const originalMediaDevices = navigator.mediaDevices;

  beforeEach(() => {
    window.history.pushState({}, '', '/patient');
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    vi.restoreAllMocks();
  });

  it('requests camera stream only on Start Camera Setup and re-attaches new video/canvas across P05 -> P06', async () => {
    const attachedVideos: HTMLVideoElement[] = [];
    let currentSnapshot: TrackingSnapshot = {
      status: 'idle',
      updatedAt: 1,
      formStatus: 'not_evaluated',
      phase: 'waiting',
      angleDeg: null,
      repCount: 0,
      repGoal: 10,
      holdElapsedMs: 0,
      holdGoalMs: null,
      holdComplete: false,
      feedbackCode: null,
      confidence: null,
      fps: null,
      missingLandmarks: [],
      errorCode: null,
    };
    const listeners = new Set<(s: TrackingSnapshot) => void>();

    const mockLiveController: RehabTrackingController = {
      attachMedia: vi.fn(async (video: HTMLVideoElement) => {
        attachedVideos.push(video);
      }),
      startExercise: vi.fn(async (_def: ExerciseDefinition) => {
        currentSnapshot = {
          ...currentSnapshot,
          status: 'ready',
          feedbackCode: 'MOVE_TOWARD_TARGET',
          updatedAt: Date.now(),
        };
        listeners.forEach((l) => l(currentSnapshot));
      }),
      pause: vi.fn(),
      resume: vi.fn(async () => {}),
      stop: vi.fn(async (): Promise<TrackingSessionResult> => ({
        exerciseId: 'elbow_flexion_extension_rep',
        startedAt: '2026-12-01T10:00:00.000Z',
        endedAt: '2026-12-01T10:01:00.000Z',
        repCount: 0,
        holdCompletedMs: 0,
        accuracyPercent: null,
        correctFrames: 0,
        evaluatedFrames: 0,
        averageFps: 20,
        stopReason: 'user_stopped',
      })),
      getSnapshot: () => currentSnapshot,
      subscribe: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      dispose: vi.fn(async () => {}),
    };

    vi.spyOn(RehabTrackingModule, 'createRehabTrackingController').mockReturnValue(
      mockLiveController
    );

    const mockTrack = {
      stop: vi.fn(),
      getSettings: () => ({ width: 1280, height: 720, frameRate: 30, deviceId: 'cam-1' }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaStreamTrack;
    const mockStream = {
      getTracks: () => [mockTrack],
      getVideoTracks: () => [mockTrack],
    } as unknown as MediaStream;
    const getUserMediaMock = vi.fn().mockResolvedValue(mockStream);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    render(
      <AppProviders>
        <PatientExperiencePage dataPort={new MockPatientDataPort()} />
      </AppProviders>
    );

    // Advance P01 -> P04
    await act(async () => {
      fireEvent.click(screen.getByTestId('p01-language-continue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p01-welcome-continue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p02-camera-consent-checkbox'));
      fireEvent.click(screen.getByTestId('p02-data-consent-share'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p02-continue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('select-exercise-elbow_flexion_extension_rep'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('pre-pain-value-2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('p04-submit-pain'));
    });

    // Privacy check: getUserMedia NOT called before Start Camera Setup button
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // P05 Start Camera Setup acquires stream and attaches P05 video element
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-start-camera-setup'));
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(mockLiveController.attachMedia).toHaveBeenCalledTimes(1);
    expect(mockLiveController.startExercise).toHaveBeenCalledTimes(1);

    // Begin Exercise -> P05 unmounts and P06 mounts a new <video>/<canvas>;
    // PatientExperiencePage must re-attach the new video element without restarting rep state.
    await act(async () => {
      fireEvent.click(screen.getByTestId('p05-begin-exercise'));
    });
    expect(screen.getByTestId('screen-p06-active-session')).toBeInTheDocument();
    expect(mockLiveController.attachMedia).toHaveBeenCalledTimes(2);
    expect(attachedVideos[0]).not.toBe(attachedVideos[1]);
    expect(attachedVideos[1].srcObject).toBe(mockStream);
    expect(mockLiveController.startExercise).toHaveBeenCalledTimes(1);
  });
});
