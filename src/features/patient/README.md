# Patient Experience & Rehabilitation Workflow (`src/features/patient/`)

Owned by **Person 4 (`feature/patient-experience`)**, integrated into the application shell via `/patient` (`AppRouter.tsx`).

## Running Patient View in Live Camera vs. Demo Simulator Mode

- **Live On-Device Camera (Default)**: Opening `/patient` uses `createRehabTrackingController()` paired with `useCamera()` (`cameraService.startStream()`). Live webcam frames and MediaPipe landmarks remain strictly in browser memory and never leave the device.
- **Demo Simulation Mode (`?mock=1`)**: Append `?mock=1` to `/patient` (or click **Switch to Demo Simulator** during Camera Setup) to exercise `P01–P10` deterministically using `MockRehabTrackingController` without hardware camera access.

## Swapping Adapters (`PatientDataPort` & `RehabTrackingController`)

Pass custom instances as optional props to `<PatientExperiencePage />`:

```tsx
<PatientExperiencePage
  dataPort={createPatientDataPort()}
  trackingController={createRehabTrackingController()}
/>
```

By default:
- `dataPort` uses `createPatientDataPort()` (`HybridPatientDataPort`), which saves consented session records offline in `localStorage` and syncs to Supabase when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are configured and the user is authenticated.
- Exercise plans and `painStopThreshold` are loaded from `PatientDataPort.getAssignedPlan()`, never hardcoded inside patient components.

## Limitations & Verification Disclosures

- **OS Speech Voices (`VOICE-02`)**: Browser `window.speechSynthesis` availability for `en-IN` and `hi-IN` depends on installed OS/browser TTS voices. When a matching Hindi or English voice is missing, `PatientVoiceCoach` disables spoken output without failing and displays a visible banner keeping translated text guidance active.
- **Clinical Thresholds (`demo_unvalidated`)**: Unreviewed demo exercises carry `clinicianReviewStatus: 'demo_unvalidated'` until reviewed and saved by a clinician in `/doctor`.
