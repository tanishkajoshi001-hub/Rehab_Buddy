import type {
  ExerciseDefinition,
  RehabTrackingController,
  TrackingSessionResult,
  TrackingSnapshot,
} from '../types';
import { backendClient } from '../../../shared/adapters/backendClient';
import { drawSkeleton } from '../../pose/utils/skeletonDrawer';
import { POSE_LANDMARKS, type NormalizedLandmark } from '../../../types/pose';

/**
 * Frontend-only RehabTrackingController that delegates all multimedia pose
 * estimation, joint angle calculation, form evaluation, and rep state machine
 * logic to the FastAPI backend via WebSocket (with HTTP fallback).
 */
export class BackendTrackingController implements RehabTrackingController {
  private sessionId: string | null = null;
  private ws: WebSocket | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private listeners = new Set<(snapshot: TrackingSnapshot) => void>();
  private telemetryListeners = new Set<(telemetry: {
    cameraFps: number;
    inferenceFps: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    activeDelegate: 'BACKEND';
    mappedJoints: null;
  }) => void>();
  private latencySamples: number[] = [];
  private frameTimerId: number | null = null;
  private scheduledNextTimerId: number | null = null;
  private readonly minFrameIntervalMs = 55; // ~18 FPS pipelined inference
  private isRunning = false;
  private isPaused = false;
  private inFlightCount = 0;
  private readonly maxWsInFlight = 2;
  private lastSentAtMs = 0;
  private mirrored = true;
  private showSkeleton = true;
  private activeDefinition: ExerciseDefinition | null = null;

  private latestSnapshot: TrackingSnapshot = {
    status: 'idle',
    updatedAt: Date.now(),
    formStatus: 'not_evaluated',
    phase: 'waiting',
    angleDeg: null,
    repCount: 0,
    repGoal: null,
    holdElapsedMs: 0,
    holdGoalMs: null,
    holdComplete: false,
    feedbackCode: null,
    confidence: null,
    fps: 0,
    missingLandmarks: [],
    errorCode: null,
  };

  constructor(options?: { mirrored?: boolean; showSkeleton?: boolean }) {
    if (options?.mirrored !== undefined) this.mirrored = options.mirrored;
    if (options?.showSkeleton !== undefined) this.showSkeleton = options.showSkeleton;
  }

  public async attachMedia(
    video: HTMLVideoElement,
    overlay: HTMLCanvasElement
  ): Promise<void> {
    this.videoElement = video;
    this.overlayCanvas = overlay;
    if (typeof document !== 'undefined') {
      this.captureCanvas = document.createElement('canvas');
    }
  }

  public async startExercise(definition: ExerciseDefinition): Promise<void> {
    this.stopCaptureLoop();
    this.closeWebSocket();
    this.inFlightCount = 0;
    this.activeDefinition = definition;
    const started = await backendClient.startTrackingSession(definition);
    this.sessionId = started.sessionId;
    this.isRunning = true;
    this.isPaused = false;
    this.updateSnapshot(started.snapshot);

    this.connectWebSocket(started.sessionId);
    this.startCaptureLoop();
  }

  public pause(_reason?: string): void {
    this.isPaused = true;
    if (this.sessionId) {
      void backendClient.pauseTrackingSession(this.sessionId).then((snap) => {
        this.updateSnapshot(snap);
      });
    }
  }

  public async resume(): Promise<void> {
    this.isPaused = false;
    if (this.sessionId) {
      const snap = await backendClient.resumeTrackingSession(this.sessionId);
      this.updateSnapshot(snap);
    }
  }

  public async stop(): Promise<TrackingSessionResult> {
    this.isRunning = false;
    this.stopCaptureLoop();
    this.closeWebSocket();

    if (this.sessionId) {
      const sid = this.sessionId;
      this.sessionId = null;
      return backendClient.stopTrackingSession(sid, 'user_stopped');
    }

    const nowIso = new Date().toISOString();
    return {
      exerciseId: this.activeDefinition?.id ?? 'unknown',
      startedAt: nowIso,
      endedAt: nowIso,
      repCount: this.latestSnapshot.repCount,
      holdCompletedMs: this.latestSnapshot.holdElapsedMs,
      accuracyPercent: null,
      correctFrames: 0,
      evaluatedFrames: 0,
      averageFps: this.latestSnapshot.fps,
      stopReason: 'user_stopped',
    };
  }

  public getSnapshot(): TrackingSnapshot {
    return this.latestSnapshot;
  }

  public subscribe(listener: (snapshot: TrackingSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.latestSnapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async dispose(): Promise<void> {
    this.isRunning = false;
    this.stopCaptureLoop();
    this.closeWebSocket();
    this.listeners.clear();
  }

  private connectWebSocket(sessionId: string): void {
    if (typeof WebSocket === 'undefined') return;
    try {
      const url = backendClient.getTrackingWebSocketUrl(sessionId);
      const ws = new WebSocket(url);
      ws.onmessage = (event) => {
        this.inFlightCount = Math.max(0, this.inFlightCount - 1);
        try {
          const data = JSON.parse(String(event.data)) as {
            snapshot?: TrackingSnapshot;
            landmarks?: NormalizedLandmark[] | null;
            inferenceMs?: number | null;
          };
          if (data.snapshot) {
            this.updateSnapshot(data.snapshot);
            this.recordTelemetry(data.snapshot.fps ?? 0, data.inferenceMs ?? null);
          }
          if (this.overlayCanvas && this.showSkeleton) {
            const targetW = this.videoElement?.videoWidth || this.overlayCanvas.clientWidth || 640;
            const targetH = this.videoElement?.videoHeight || this.overlayCanvas.clientHeight || 480;
            if (this.overlayCanvas.width !== targetW || this.overlayCanvas.height !== targetH) {
              this.overlayCanvas.width = targetW;
              this.overlayCanvas.height = targetH;
            }
            const ctx = this.overlayCanvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
              if (data.landmarks) {
                const angleCfg = this.activeDefinition?.angle;
                const pIdx = angleCfg
                  ? POSE_LANDMARKS[angleCfg.proximal as keyof typeof POSE_LANDMARKS]
                  : undefined;
                const vIdx = angleCfg
                  ? POSE_LANDMARKS[angleCfg.vertex as keyof typeof POSE_LANDMARKS]
                  : undefined;
                const dIdx = angleCfg
                  ? POSE_LANDMARKS[angleCfg.distal as keyof typeof POSE_LANDMARKS]
                  : undefined;
                const activeTripletIndices: [number, number, number] | undefined =
                  pIdx !== undefined && vIdx !== undefined && dIdx !== undefined
                    ? [pIdx, vIdx, dIdx]
                    : undefined;

                drawSkeleton(
                  ctx,
                  data.landmarks,
                  this.overlayCanvas.width,
                  this.overlayCanvas.height,
                  {
                    mirrored: this.mirrored,
                    formStatus: data.snapshot?.formStatus,
                    angleDeg: data.snapshot?.angleDeg,
                    side: this.activeDefinition?.side,
                    activeTripletIndices,
                  }
                );
              }
            }
          }
        } catch {
          // ignore malformed frames
        }
        if (this.isRunning && !this.isPaused && typeof window !== 'undefined') {
          const elapsed = performance.now() - this.lastSentAtMs;
          const delay = Math.max(0, this.minFrameIntervalMs - elapsed);
          if (delay <= 4) {
            void this.captureAndSendFrame();
          } else {
            if (this.scheduledNextTimerId !== null) {
              window.clearTimeout(this.scheduledNextTimerId);
            }
            this.scheduledNextTimerId = window.setTimeout(() => {
              this.scheduledNextTimerId = null;
              void this.captureAndSendFrame();
            }, delay);
          }
        }
      };
      ws.onopen = () => {
        this.inFlightCount = 0;
        void this.captureAndSendFrame();
      };
      ws.onerror = () => {
        this.inFlightCount = 0;
      };
      ws.onclose = () => {
        this.inFlightCount = 0;
      };
      this.ws = ws;
    } catch {
      this.ws = null;
    }
  }

  private closeWebSocket(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private startCaptureLoop(): void {
    this.stopCaptureLoop();
    if (typeof window === 'undefined') return;
    // Drive pipelined frame capture smoothly while guarding against dropped frames
    this.frameTimerId = window.setInterval(() => {
      if (this.inFlightCount > 0 && performance.now() - this.lastSentAtMs > 1200) {
        this.inFlightCount = 0;
      }
      const wsOpen = this.ws && this.ws.readyState === WebSocket.OPEN;
      const limit = wsOpen ? this.maxWsInFlight : 1;
      if (this.inFlightCount < limit && performance.now() - this.lastSentAtMs >= this.minFrameIntervalMs) {
        void this.captureAndSendFrame();
      }
    }, 55);
  }

  private stopCaptureLoop(): void {
    if (this.frameTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.frameTimerId);
      this.frameTimerId = null;
    }
    if (this.scheduledNextTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.scheduledNextTimerId);
      this.scheduledNextTimerId = null;
    }
  }

  private async captureAndSendFrame(): Promise<void> {
    if (!this.isRunning || this.isPaused || !this.sessionId || !this.videoElement || !this.captureCanvas) {
      return;
    }
    const wsOpen = this.ws && this.ws.readyState === WebSocket.OPEN;
    const limit = wsOpen ? this.maxWsInFlight : 1;
    if (this.videoElement.readyState < 2 || this.inFlightCount >= limit) return;

    const srcW = this.videoElement.videoWidth || 640;
    const srcH = this.videoElement.videoHeight || 480;
    // Downscale to 160px wide for fast upload & low-latency PoseLandmarker inference
    const capW = Math.min(160, srcW);
    const capH = Math.max(90, Math.round((srcH / srcW) * capW));
    if (this.captureCanvas.width !== capW || this.captureCanvas.height !== capH) {
      this.captureCanvas.width = capW;
      this.captureCanvas.height = capH;
    }

    const ctx = this.captureCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(this.videoElement, 0, 0, capW, capH);
    const timestampMs = performance.now();

    if (wsOpen && this.ws) {
      if (this.ws.bufferedAmount > 65536) {
        return;
      }
      this.inFlightCount += 1;
      this.lastSentAtMs = timestampMs;
      if (typeof this.captureCanvas.toBlob === 'function') {
        this.captureCanvas.toBlob(
          (blob) => {
            if (blob && this.ws && this.ws.readyState === WebSocket.OPEN && this.isRunning && !this.isPaused) {
              this.ws.send(blob);
            } else {
              this.inFlightCount = Math.max(0, this.inFlightCount - 1);
            }
          },
          'image/jpeg',
          0.38
        );
      } else {
        const imageBase64 = this.captureCanvas.toDataURL('image/jpeg', 0.38);
        this.ws.send(JSON.stringify({ imageBase64, width: capW, height: capH, timestampMs }));
      }
      return;
    }

    const imageBase64 = this.captureCanvas.toDataURL('image/jpeg', 0.42);

    this.inFlightCount += 1;
    this.lastSentAtMs = timestampMs;
    try {
      const res = await backendClient.processTrackingFrame(this.sessionId, {
        imageBase64,
        width: capW,
        height: capH,
        timestampMs,
      });
      this.updateSnapshot(res.snapshot);
      this.recordTelemetry(res.snapshot.fps ?? 0, res.inferenceMs ?? null);
    } finally {
      this.inFlightCount = Math.max(0, this.inFlightCount - 1);
    }
  }

  protected emitTelemetrySnapshot(
    listener: (telemetry: {
      cameraFps: number;
      inferenceFps: number;
      avgLatencyMs: number;
      p95LatencyMs: number;
      activeDelegate: 'BACKEND';
      mappedJoints: null;
    }) => void
  ): () => void {
    this.telemetryListeners.add(listener);
    listener(this.computeTelemetry(this.latestSnapshot.fps ?? 0));
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  private recordTelemetry(fps: number, inferenceMs: number | null): void {
    if (typeof inferenceMs === 'number' && Number.isFinite(inferenceMs)) {
      this.latencySamples.push(inferenceMs);
      if (this.latencySamples.length > 30) {
        this.latencySamples.shift();
      }
    }
    const tel = this.computeTelemetry(fps);
    for (const listener of this.telemetryListeners) {
      listener(tel);
    }
  }

  private computeTelemetry(fps: number) {
    const roundedFps = Math.round(fps);
    if (this.latencySamples.length === 0) {
      return {
        cameraFps: roundedFps,
        inferenceFps: roundedFps,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
        activeDelegate: 'BACKEND' as const,
        mappedJoints: null,
      };
    }
    const sorted = [...this.latencySamples].sort((a, b) => a - b);
    const avg = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
    const p95 = Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]);
    return {
      cameraFps: roundedFps,
      inferenceFps: roundedFps,
      avgLatencyMs: avg,
      p95LatencyMs: p95,
      activeDelegate: 'BACKEND' as const,
      mappedJoints: null,
    };
  }

  private updateSnapshot(next: TrackingSnapshot): void {
    this.latestSnapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }
}
