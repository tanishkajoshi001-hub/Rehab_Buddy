/**
 * @fileoverview Patient Experience & Rehabilitation Workflow Module Barrel.
 * @owner Person 4 (feature/patient-experience)
 */

export {
  PAIN_RATING_MIN,
  PAIN_RATING_MAX,
  isValidPainRating,
  isValidPainStopThreshold,
  evaluatePreSessionPain,
  evaluatePostSessionPain,
  type PainCheckFailureReason,
  type PainThresholdEvaluation,
} from './safety/painSafety';

export {
  mapTrackingResultToSessionRecord,
  persistSessionIfConsented,
  type MapTrackingResultInput,
} from './mappers/sessionRecordMapper';

export {
  ALLOWED_PATIENT_TRANSITIONS,
  createInitialPatientWorkflow,
  canTransition,
  canEnterActiveSession,
  reducePatientWorkflow,
  type PatientWorkflowState,
  type SessionSaveStatus,
  type PatientWorkflowContext,
  type PatientWorkflowEvent,
} from './workflow/patientWorkflow';

export {
  DEMO_PATIENT_ID,
  DEMO_PLAN_ID,
  DEFAULT_DEMO_PAIN_STOP_THRESHOLD,
  DEMO_SESSION_HISTORY,
  createDemoAssignedExercises,
  createDemoPatientPlan,
  MockPatientDataPort,
  createMockPatientDataPort,
  type DemoDataPortMode,
  type MockPatientDataPortOptions,
} from './demo/mockPatientDataPort';

export {
  MockRehabTrackingController,
  createMockRehabTrackingController,
  type MockControllerOptions,
} from './demo/mockRehabTrackingController';

export {
  PatientExperiencePage,
  type PatientExperiencePageProps,
} from './PatientExperiencePage';

export { CameraSetupScreen, type CameraSetupScreenProps } from './components/CameraSetupScreen';
export {
  ActiveExerciseScreen,
  type ActiveExerciseScreenProps,
} from './components/ActiveExerciseScreen';
export {
  PostSessionPainScreen,
  type PostSessionPainScreenProps,
} from './components/PostSessionPainScreen';
export {
  SessionSummaryScreen,
  type SessionSummaryScreenProps,
} from './components/SessionSummaryScreen';
