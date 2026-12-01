import type { PatientTranslations } from './types';

export const patientEn: PatientTranslations = {
  common: {
    demoBannerTitle: 'DEMO DATA MODE',
    demoBannerBody:
      'Sample plan, tracking adapter, and thresholds shown here are demo test data only and have not been reviewed by a clinician.',
    unvalidatedBadge: 'Demo — Unvalidated',
    reviewedBadge: 'Clinician Reviewed',
    medicalAdviceNotice:
      'RehabBuddy supports a doctor-prescribed rehabilitation plan and does not replace professional medical advice.',
    backButton: 'Back',
    continueButton: 'Continue',
    retryButton: 'Try Again',
    changeLanguageLabel: 'Change language',
    notAvailable: 'Not available',
    viewProgressButton: 'View Progress',
  },
  p01: {
    stepBadge: 'Step 1 • Language & Welcome',
    languageHeading: 'Choose Your Language',
    languageSubheading:
      'All instructions, pain checks, and guidance will appear in the language you select.',
    englishOptionTitle: 'English',
    englishOptionSubtitle: 'Continue with English text and labels',
    hindiOptionTitle: 'हिंदी (Hindi)',
    hindiOptionSubtitle: 'हिंदी में निर्देश और मार्गदर्शन देखें',
    selectedBadge: 'Selected',
    welcomeHeading: 'Welcome to RehabBuddy',
    welcomeLead:
      'RehabBuddy helps you follow your doctor-assigned home exercises step by step with calm guidance and safety checks.',
    welcomePoints: [
      'Review today’s assigned exercises before starting.',
      'Check your pain level before and after each exercise.',
      'Pause or stop anytime if you feel discomfort.',
    ],
    welcomeMedicalTitle: 'Important Medical Notice',
    welcomeMedicalBody:
      'RehabBuddy supports a doctor-prescribed rehabilitation plan and does not diagnose conditions or replace professional medical advice.',
    startJourneyCta: 'Continue to Privacy Notice',
  },
  p02: {
    stepBadge: 'Step 2 • Privacy & Consent',
    heading: 'Camera & Data Privacy Choices',
    subheading:
      'Please review how your camera and exercise summary data are handled before viewing today’s plan.',
    cameraSectionTitle: '1. On-Device Camera Processing',
    cameraOnDeviceNote:
      'Your camera starts only when you press Start Camera Setup. Raw camera video is processed on this device and is never recorded or uploaded by RehabBuddy.',
    cameraNotMedicalNote:
      'Allowing camera use is not medical consent and does not automatically share your progress with a doctor.',
    cameraConsentCheckboxLabel:
      'I understand that the camera is processed on-device and consent to starting camera setup in the next steps.',
    dataSectionTitle: '2. Sharing Session Summary Data (Optional)',
    dataSectionDescription:
      'Choose whether to store and share derived session numbers (rep counts, hold time, accuracy when available, and pain ratings) with your assigned doctor. No raw video is ever shared.',
    dataShareOptionTitle: 'Save and share derived session summary',
    dataShareOptionDesc:
      'Store reps, hold time, and pain ratings so they appear in your history and can be shared with your doctor.',
    dataLocalOnlyOptionTitle: 'Do not save or share session history',
    dataLocalOnlyOptionDesc:
      'You can still do your session locally and view your end-of-session summary on screen without saving it.',
    consentRequiredHint:
      'Please confirm the on-device camera notice and choose a session summary preference to continue.',
    exitButton: 'Exit Without Camera Consent',
    exitHeading: 'Camera Consent Not Granted',
    exitBody:
      'RehabBuddy will not start the camera without your consent. You can return anytime if you decide to continue.',
    returnToConsentButton: 'Return to Privacy Choices',
  },
  p03: {
    stepBadge: 'Step 3 • Today’s Plan',
    heading: 'Today’s Assigned Exercises',
    subheading:
      'Select an exercise from your assigned plan. Patients cannot edit prescribed targets or add new exercises.',
    loadingLabel: 'Loading your assigned exercise plan...',
    emptyTitle: 'No Assigned Plan Found',
    emptyBody:
      'There are no exercises assigned to your profile right now. Please contact your doctor or physiotherapist.',
    loadErrorTitle: 'Could Not Load Assigned Plan',
    loadErrorBody:
      'We could not retrieve your exercise plan right now. Please check and try again.',
    readOnlyNote:
      'Plan targets are set by your clinician and are read-only.',
    demoConfigNotice:
      'Demo Configuration Notice: These demo targets are unvalidated engineering values and are not a medical recommendation until reviewed by a qualified clinician.',
    bodyRegionLabel: 'Body Region',
    upperLimbLabel: 'Upper Limb (Elbow)',
    repGoalLabel: 'Target Reps',
    holdGoalLabel: 'Target Hold',
    missingVisualTitle: 'Demo Visual Unavailable',
    missingVisualBody:
      'The local demonstration visual could not be loaded for this exercise.',
    selectExerciseCta: 'Start Pain Check for This Exercise',
    instructionsHeading: 'How to perform this exercise',
    thresholdConfigLabel: 'Configured Demo Pain-Stop Threshold',
  },
  p04: {
    stepBadge: 'Step 4 • Pre-Session Pain Check',
    heading: 'How is your pain right now?',
    subheading:
      'Rate your current pain on a scale from 0 to 10 before starting the exercise.',
    selectedExerciseLabel: 'Selected Exercise',
    scaleLegend: 'Current pain rating from 0 (no pain) to 10 (worst pain)',
    lowPainEndpoint: '0 • No pain',
    moderatePainLabel: '5 • Moderate',
    highPainEndpoint: '10 • Worst possible pain',
    selectedPainLabel: 'Selected rating',
    noSelectionLabel: 'Please select a number from 0 to 10.',
    selectionRequiredError: 'Select one pain score from 0 to 10 before continuing.',
    demoThresholdNotePrefix: 'Active plan pain-stop threshold (non-clinical demo test value):',
    demoThresholdNoteSuffix: 'out of 10.',
    safetyBlockedTitle: 'Please Stop & Contact Your Doctor',
    safetyBlockedReasonThreshold:
      'Your pain rating meets or exceeds the configured stop threshold. For your safety, RehabBuddy has blocked starting this exercise.',
    safetyBlockedReasonInvalidConfig:
      'The plan’s pain-stop threshold is missing or invalid. For your safety, RehabBuddy cannot start this session without a valid threshold.',
    safetyBlockedGuidance:
      'Please rest your arm and contact your doctor or physiotherapist before attempting this exercise again.',
    backToPlanButton: 'Back to Today’s Plan',
  },
  p05: {
    stepBadge: 'Step 5 • Camera Setup & Positioning',
    heading: 'Position Yourself for Tracking',
    subheading:
      'Start the tracking surface and confirm your upper body is clearly visible before beginning.',
    startCameraSetupButton: 'Start Camera Setup',
    startExerciseButton: 'Begin Exercise',
    retrySetupButton: 'Retry Setup',
    stopSetupButton: 'Stop & Continue to Pain Check',
    backToPlanButton: 'Back to Today’s Plan',
    videoAriaLabel: 'Tracking surface preview',
    mockAdapterBadge: 'DEMO TRACKING ADAPTER',
    liveCameraBadge: 'LIVE ON-DEVICE CAMERA',
    useDemoSimulatorButton: 'Switch to Demo Simulator',
    useLiveCameraButton: 'Use Live Camera',
    caregiverNoteTitle: 'Need help placing your phone?',
    caregiverNoteBody:
      'A caregiver may help position your phone or laptop at chest height. No caregiver details are collected or stored.',
    checklistDistanceTitle: 'Distance: 1.5 to 2 meters',
    checklistDistanceDesc: 'Step back so your shoulder, elbow, and wrist fit inside the frame.',
    checklistLightingTitle: 'Clear Frontal Lighting',
    checklistLightingDesc: 'Face a light source or window and avoid bright light directly behind you.',
    checklistStabilityTitle: 'Stable Surface',
    checklistStabilityDesc: 'Rest your phone or laptop on a steady table at chest height.',
    statusIdle: 'Camera setup has not started yet. Press Start Camera Setup when ready.',
    statusInitializing: 'Preparing tracking surface...',
    statusReady: 'Tracking is ready. You can begin the exercise.',
    statusNoPerson: 'No person detected. Move into the camera view so your upper body is visible.',
    statusLowConfidence: 'Pose is not clear yet. Adjust lighting or move so your arm is visible.',
    statusErrorTitle: 'Camera or Tracking Setup Issue',
    statusErrorRecovery:
      'Check camera permissions and ensure no other application is blocking your camera, then try again.',
    missingLandmarksLabel: 'Areas not clearly visible',
    demoSetupControlsTitle: 'DEMO TRACKING CONTROLS (Setup Simulation)',
    demoSimulateNoPerson: 'Simulate No Person',
    demoSimulateLowConfidence: 'Simulate Low Confidence',
    demoSimulateReady: 'Simulate Ready',
    demoSimulateError: 'Simulate Camera Error',
  },
  p06: {
    stepBadge: 'Step 6 • Active Exercise',
    goalLabelReps: 'Rep Goal',
    goalLabelHold: 'Hold Goal',
    repsCompletedLabel: 'Valid Reps',
    holdElapsedLabel: 'Hold Time',
    phaseLabel: 'Movement Phase',
    angleLabel: 'Tracked Angle',
    guidanceLabel: 'Guidance',
    noGuidanceYet: 'Follow the exercise slowly and steadily.',
    formStatus: {
      correct: 'Form: Correct',
      incorrect: 'Form: Needs Adjustment',
      insufficient_data: 'Cannot Assess Movement (Tracking Unclear)',
      not_evaluated: 'Waiting for Movement',
    },
    phases: {
      waiting: 'Waiting at Start',
      outbound: 'Moving to Target',
      target: 'Target Reached',
      returning: 'Returning to Start',
      holding: 'Holding Steady',
      complete: 'Goal Complete',
    },
    feedbackCodes: {
      MOVE_TOWARD_TARGET: 'Move slowly toward the target position.',
      TARGET_REACHED: 'Target position reached.',
      RETURN_TO_START: 'Slowly return to the starting position.',
      FORM_OUT_OF_RANGE: 'Adjust your arm position.',
      POSE_NOT_CLEAR: 'Move so your arm is clearly visible.',
      PERSON_NOT_VISIBLE: 'Move into the camera view.',
      EXERCISE_COMPLETE: 'Exercise goal completed.',
      SESSION_PAUSED: 'Session paused.',
      CLINICAL_PAUSE: 'Session paused for safety.',
    },
    voiceMuteButton: 'Mute Voice',
    voiceUnmuteButton: 'Unmute Voice',
    voiceReplayButton: 'Replay Guidance',
    voiceUnavailableNote:
      'Spoken voice for this language is unavailable in this browser; text guidance remains active.',
    voiceMutedNote: 'Voice guidance is muted. Text guidance remains active.',
    demoSessionControlsTitle: 'DEMO TRACKING CONTROLS (Session Simulation)',
    demoEmitRepStep: '+1 Demo Rep',
    demoEmitHoldStep: '+1s Demo Hold',
    demoEmitOutOfRange: 'Out of Range',
    demoEmitPoseNotClear: 'Low Confidence',
    demoEmitPersonLost: 'Person Lost',
    demoEmitGoalComplete: 'Complete Goal',
    demoEmitCameraError: 'Camera Failure',
  },
  p07: {
    pauseButton: 'Pause',
    resumeButton: 'Resume',
    stopButton: 'Stop Session',
    painStopButton: 'Stop Due to Pain',
    pausedTitle: 'Session Paused',
    pausedBody:
      'Your counts are preserved. Rest as needed, then choose Resume or Stop Session.',
    degradedTitle: 'Cannot Assess Movement',
    degradedBody:
      'Tracking paused because your arm or body is not clearly visible. Your completed counts are preserved.',
    preservedCountsLabel: 'Preserved counts from controller',
    goalReachedTitle: 'Exercise Goal Completed',
    goalReachedBody:
      'Your prescribed target was reached and totals are frozen. Continue to record your post-session pain rating.',
    stoppedTitle: 'Session Stopped',
    stoppedBodyUser:
      'You stopped the session. Your valid completed counts have been frozen. Continue to record your post-session pain.',
    stoppedBodyPain:
      'Session stopped due to pain. Please rest your arm and continue to record your post-session pain rating.',
    stoppedBodyError:
      'Tracking or camera connection was interrupted, so the session stopped safely with your valid counts preserved.',
    proceedToPostPainButton: 'Continue to Post-Session Pain Check',
    resumeBlockedPainTitle: 'Cannot Resume Due to Pain Threshold',
    resumeBlockedPainBody:
      'Pain meets or exceeds the configured stop threshold. Please stop and contact your doctor.',
  },
  p08: {
    stepBadge: 'Step 7 • Post-Session Pain Check',
    heading: 'How is your pain after the exercise?',
    subheading:
      'Rate your current pain on a scale from 0 to 10 so it can be included in your session summary.',
    earlyStopNote:
      'This exercise stopped early. Your partial valid counts and stop reason are preserved.',
    scaleLegend: 'Post-session pain rating from 0 (no pain) to 10 (worst pain)',
    selectedPainLabel: 'Selected rating',
    noSelectionLabel: 'Please select a number from 0 to 10.',
    selectionRequiredError: 'Select one post-session pain score from 0 to 10.',
    submitSummaryButton: 'View Session Summary',
  },
  p09: {
    stepBadge: 'Step 8 • Session Summary',
    heading: 'Session Summary',
    outcomes: {
      completed: 'Completed',
      partial: 'Partially Completed (Stopped Early)',
      user_stopped: 'User Stopped',
      safety_stopped: 'Safety Stopped (Pain)',
      error_stopped: 'Stopped (Camera / Tracking Interruption)',
    },
    exerciseLabel: 'Exercise',
    dateTimeLabel: 'Date & Time',
    durationLabel: 'Duration',
    secondsUnit: 's',
    repsLabel: 'Completed Reps',
    holdTimeLabel: 'Hold Time',
    accuracyLabel: 'Observed Form Accuracy',
    painBeforeLabel: 'Pain Before',
    painAfterLabel: 'Pain After',
    stopReasonLabel: 'Completion / Stop Status',
    stopReasons: {
      completed: 'Goal completed',
      user_stopped: 'Stopped by patient',
      safety_stop_pain: 'Stopped for pain safety',
      tracking_error: 'Tracking interruption',
      camera_lost: 'Camera connection lost',
    },
    painAlertTitle: 'Pain Alert: Stop & Contact Your Doctor',
    painAlertBody:
      'Your pain rating reached or exceeded the configured threshold. Do not continue exercising; rest and contact your doctor or physiotherapist.',
    saveStatusSaving: 'Saving session record...',
    saveStatusSaved: 'Session record saved.',
    saveStatusErrorTitle: 'Could Not Save Session Record',
    saveStatusErrorBody:
      'Your summary is visible below, but saving to the repository failed. You can retry without duplicating records.',
    retrySaveButton: 'Retry Save',
    consentDeclinedTitle: 'History Not Saved (Per Your Privacy Choice)',
    consentDeclinedBody:
      'You declined derived-data storage and sharing, so this session was not saved or sent. This summary remains visible in memory only.',
    viewProgressCta: 'View Progress History',
    backToPlanCta: 'Back to Today’s Plan',
  },
  p10: {
    stepBadge: 'Step 9 • Progress History',
    heading: 'Session Progress',
    subheading:
      'Observed sessions recorded through your data port. Only measured values are shown.',
    loadingLabel: 'Loading session history...',
    loadErrorTitle: 'Could Not Load Session History',
    loadErrorBody:
      'We could not retrieve saved session records right now. Please try again.',
    emptyTitle: 'No Saved Sessions Yet',
    emptyBody:
      'Completed sessions appear here when derived-data saving is enabled.',
    summarySessionsLabel: 'Sessions Recorded',
    summaryRepsLabel: 'Repetitions Completed',
    summaryHoldLabel: 'Total Hold Time',
    chartTitle: 'Reps & Sessions Across Days',
    chartSubtitle: 'Daily recorded repetitions and observed form accuracy where available.',
    tableTitle: 'Session History Table',
    colDate: 'Date',
    colExercise: 'Exercise',
    colReps: 'Reps',
    colHold: 'Hold',
    colAccuracy: 'Accuracy',
    colPain: 'Pain (Before → After)',
    colOutcome: 'Status',
    backToPlanButton: 'Back to Today’s Plan',
    backToSummaryButton: 'Back to Latest Summary',
  },
  exercises: {
    elbow_flexion_extension_rep: {
      displayName: 'Elbow Flexion-Extension (Demo)',
      shortDescription:
        'Slowly bend your elbow upward toward the target angle, then return gently to the straight resting position.',
      steps: [
        'Keep your upper arm steady at your side.',
        'Slowly bend your forearm upward without forcing through sharp pain.',
        'Lower your forearm smoothly back to the starting position.',
      ],
      visualAlt: 'Demo diagram showing elbow bending from start position to target angle',
    },
    elbow_isometric_hold: {
      displayName: 'Elbow Isometric Hold (Demo)',
      shortDescription:
        'Bend your elbow to the target angle and hold your arm steady for the required hold time.',
      steps: [
        'Keep your shoulder relaxed and upper arm steady.',
        'Raise your forearm to the target angle shown.',
        'Hold steady until the timer completes, then relax.',
      ],
      visualAlt: 'Demo diagram showing elbow held steady at target angle with timer',
    },
    elbow_gentle_flexion_rep: {
      displayName: 'Elbow Gentle Flexion (Low-ROM Demo)',
      shortDescription:
        'Slowly bend your elbow comfortably to the gentle mid-range target angle (~90°) and return smoothly.',
      steps: [
        'Keep your upper arm relaxed against your side.',
        'Bend your forearm upward smoothly only to a comfortable mid-range angle.',
        'Lower your forearm slowly back to the resting extended position.',
      ],
      visualAlt: 'Demo diagram showing gentle mid-range elbow flexion and extension',
    },
  },
};
