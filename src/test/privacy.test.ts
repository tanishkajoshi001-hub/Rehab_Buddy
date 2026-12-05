import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { CameraService } from '../features/camera/services/cameraService';

describe('Camera Privacy & Zero-Audio Guarantees', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never uses third-party CDN URLs or MediaRecorder in tracking/camera frontend files', () => {
    const controllerSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/rehab-tracking/services/backendTrackingController.ts'),
      'utf8'
    );
    const cameraSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/camera/services/cameraService.ts'),
      'utf8'
    );

    for (const src of [controllerSource, cameraSource]) {
      expect(src).not.toMatch(/cdn\.jsdelivr\.net|unpkg\.com/i);
      expect(src).not.toMatch(/MediaRecorder/i);
    }
  });

  it('enforces audio: false when requesting camera media stream', async () => {
    const mockTrack = {
      stop: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      getSettings: () => ({ width: 640, height: 480, frameRate: 30 }),
    } as unknown as MediaStreamTrack;
    const mockStream = {
      getTracks: () => [mockTrack],
      getVideoTracks: () => [mockTrack],
    } as unknown as MediaStream;

    const getUserMediaSpy = vi.fn().mockResolvedValue(mockStream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaSpy,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    const cameraService = new CameraService();
    await cameraService.startStream();

    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);
    const constraints = getUserMediaSpy.mock.calls[0][0] as MediaStreamConstraints;
    expect(constraints.audio).toBe(false);

    cameraService.stopStream();
  });
});
