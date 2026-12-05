import type {
  ExerciseDefinition,
  RehabTrackingController,
  TrackingSnapshot,
} from '../types';
import type { PoseDelegate, MappedRehabilitationJoints } from '../../../types/pose';
import { ELBOW_FLEXION_EXTENSION_REP } from '../config/exercises';
import { BackendTrackingController } from './backendTrackingController';

export interface ControllerRenderOptions {
  mirrored?: boolean;
  showSkeleton?: boolean;
  preferredDelegate?: PoseDelegate;
}

export interface ControllerTelemetryUpdate {
  cameraFps: number;
  inferenceFps: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activeDelegate: PoseDelegate | null;
  mappedJoints: MappedRehabilitationJoints | null;
}

/**
 * Frontend controller that delegates all pose estimation and motion state-machine
 * processing to the FastAPI backend via BackendTrackingController.
 */
export class RehabTrackingControllerImpl
  extends BackendTrackingController
  implements RehabTrackingController
{
  constructor(_initialDefinition?: ExerciseDefinition, options?: ControllerRenderOptions) {
    super(options);
  }

  public setRenderOptions(_options: ControllerRenderOptions): void {
    // Render options are configured on construction or via backend tracking surface.
  }

  public subscribeTelemetry(
    listener: (telemetry: ControllerTelemetryUpdate) => void
  ): () => void {
    return this.emitTelemetrySnapshot(listener);
  }

  public reset(): void {
    void this.dispose();
  }

  public getLatestSnapshot(): TrackingSnapshot {
    return this.getSnapshot();
  }
}

export function createRehabTrackingController(
  initialDefinition: ExerciseDefinition = ELBOW_FLEXION_EXTENSION_REP,
  options?: ControllerRenderOptions
): RehabTrackingController {
  return new RehabTrackingControllerImpl(initialDefinition, options);
}
