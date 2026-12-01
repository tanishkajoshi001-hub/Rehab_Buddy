# RehabBuddy — Final Product QA Report (Mission 11)

- **Branch:** `feature/backend-doctor-release`
- **Base Commit:** `8ca0431` (with uncommitted Mission 11 QA fixes & regression tests; not committed or merged per Mission 11 instructions)
- **Final QA Verdict:** **`PRODUCT QA PASSED WITH CAVEATS`**

---

## 1. Defects Found & Fixed During QA

1. **Workflow State Deadlock on `READY -> SETUP_ERROR` (`src/features/patient/workflow/patientWorkflow.ts`):**
   - **Defect:** `ALLOWED_PATIENT_TRANSITIONS.READY` (`line 73`) only listed `['ACTIVE', 'STOPPED', 'CAMERA_SETUP']`. When P05 was already in `READY` and a camera/device failure emitted `CAMERA_SETUP_FAILED`, `reducePatientWorkflow` silently ignored it, leaving the user stuck with an enabled `Begin Exercise` button over a failed camera.
   - **Fix:** Added `'SETUP_ERROR'` to `ALLOWED_PATIENT_TRANSITIONS.READY`; verified cleanly via Playwright E2E (`p05-demo-error` -> `p05-retry-setup` -> recovery).
2. **Mobile P06 Controls Bar Covering Disclaimer & Footer (`src/features/patient/components/ActiveExerciseScreen.tsx`):**
   - **Defect:** On mobile viewports (`390×844` / `360×800`), the `fixed bottom-0 inset-x-0` P07 controls bar covered `MedicalDisclaimerBanner` and `<footer>` at the bottom of P06 (`mobile-chrome/patient-p06-active.png`).
   - **Fix:** Switched to flow-respecting `sticky bottom-2 z-30 rounded-2xl ... sm:static` spacing and verified visually on `390×844` and `360×800` screenshots.
3. **Narrow Mobile Doctor Workspace Save Button & Table Legibility (`src/features/doctor/DoctorWorkspacePage.tsx`):**
   - **Defect:** At `360×800`, `Save Assigned Plan` wrapped into three lines beside the mode hint (`narrow-360x800-doctor.png`), and the session history table displayed raw internal `exerciseId` strings (`elbow_isometric_hold`). Also added `data-testid="doctor-hold-seconds-<id>"` for hold-duration automation.
   - **Fix:** Switched save footer row to `flex-col sm:flex-row sm:items-center` with full-width/no-wrap button styling and resolved human-readable exercise names (`DEMO_EXERCISES[rec.exerciseId]?.name ?? rec.exerciseId`).
4. **Header & Nav Mobile Touch Target Height (`src/components/layout/Header.tsx`, `src/app/layouts/AppLayout.tsx`):**
   - **Defect:** Language switcher buttons and nav links used `min-h-[36px]`, below accessible touch targets on mobile.
   - **Fix:** Increased mobile height to `min-h-[44px] sm:min-h-[40px]` and asserted `>= 44px` height in Playwright.

---

## 2. Tested Workflows & Verification Outcomes (`task-1586`)

- **Lint (`npm run lint`):** **PASS** (`0` errors, `0` warnings).
- **Typecheck (`npm run typecheck`):** **PASS** (`0` errors).
- **Unit & Integration Tests (`npm run test`):** **PASS** — **20 test files, 149 tests passed**, `0` failed, `0` skipped:
  - *Motion Engine Real Controller Lifecycle ([qaControllerAndSafety.test.ts](../../src/test/qaControllerAndSafety.test.ts)):* Verified `RehabTrackingControllerImpl` with `1280×720` pixel-scaled landmark math, confidence filtering (`< 0.65 -> insufficient_data`), single-rep cycle (`165° -> 60° >= 200ms -> 165°` without duplicate counting), isometric hold `pause()`/`resume()` accumulation, accurate `stop()` summary, and `dispose()` stopping tracks + clearing `srcObject` + closing `poseService` (uses mocked `poseService.detectVideoFrame` landmarks for determinism).
  - *Adversarial Pain Safety & Voice Fallback ([qaControllerAndSafety.test.ts](../../src/test/qaControllerAndSafety.test.ts)):* Verified pain `0`, `threshold - 1`, `threshold`, `threshold + 1`, `null`, negative/float/out-of-range rejection, invalid/missing threshold block, safety-stop immutability after `Pause -> Stop Due to Pain`, EN/HI voice dispatch, `2500ms` duplicate suppression, mute persistence, language-change cancellation, and unsupported voice fallback.
  - *Offline Persistence, Architecture Boundaries & Doctor Portal:* `offlineStoreAndSync.test.ts` (7 tests), `architectureBoundaries.test.ts` (4 tests), `doctorWorkspaceAndAdapters.test.tsx` (3 tests), `patientExperienceFlow.test.tsx` (5 tests), `patientLiveCameraBridge.test.tsx` (1 test).
- **Production Build (`npm run build`):** **PASS** (`6.43s`) — emitted `dist/sw.js` (`2.80 kB`), `dist/assets/doctor-Bitbn5tu.js` (`22.12 kB`), `dist/assets/index-hobo3OZr.js` (`468.36 kB`), `dist/assets/index-DHPJeGgL.css` (`36.92 kB`).
- **Playwright End-to-End Suite (`npx playwright test --reporter=list`):** **PASS** — **30 passed (`27.2s`)** across `desktop-chrome` & `mobile-chrome`:
  - `e2e/qa-regression.spec.ts` (12 tests across both projects):
    - Closed-loop **Doctor -> Patient -> Doctor** workflow (`painStopThreshold = 6`, `repGoal = 12`, `holdSeconds = 5`, assigned `elbow_gentle_flexion_rep`, completed 5s `Elbow Isometric Hold`, post-pain `6`, verified saved row `Elbow Isometric Hold` + `5.0s` + `0 → 6` in Doctor session table).
    - **Pause -> Pain Safety Stop** non-bypassability & **P02 Consent Exit** recovery.
    - **Responsive & Accessibility Audit** at **1440×900**, **1366×768**, **390×844**, and **360×800** across `/`, `/patient` (P06), and `/doctor`: zero horizontal overflow, zero page errors, keyboard `Tab` focusability, and mobile language touch target `>= 44px`.
  - `e2e/offline-pwa.spec.ts` (2), `e2e/doctor-workspace.spec.ts` (2), `e2e/patient-experience.spec.ts` (4), `e2e/camera-pose.spec.ts` (10).

---

## 3. Visually Inspected Screenshots

- `test-results/screenshots/desktop-chrome/patient-p06-active.png` (side-by-side P06 camera surface & telemetry column aligned cleanly)
- `test-results/qa-screenshots/desktop-1440x900-patient-p06.png` & `desktop-1440x900-doctor.png`
- `test-results/qa-screenshots/laptop-1366x768-patient-p06.png` & `laptop-1366x768-doctor.png`
- `test-results/qa-screenshots/mobile-390x844-patient-p06.png` & `mobile-390x844-doctor.png`
- `test-results/qa-screenshots/narrow-360x800-patient-p06.png` & `narrow-360x800-doctor.png` (verified P07 bar clears footer and `Save Assigned Plan` renders cleanly in one full-width button)

---

## 4. Original PRD Traceability (`F1–F9` & `FR1–FR9`)

| ID | Feature / Requirement | Status | Evidence Summary |
| :--- | :--- | :--- | :--- |
| **F1** | Camera pose detection | **PARTIAL** | Real webcam P05 stream + MediaPipe loading verified; synthetic camera E2E passes; mid-range Android FPS unverified |
| **F2** | Exercise library | **PASS** | 3 Elbow & Forearm configs (`elbow_flexion_extension_rep`, `elbow_isometric_hold`, `elbow_gentle_flexion_rep`), all `demo_unvalidated` |
| **F3** | Posture check | **PASS** | `angleCalculator.ts`, `formEvaluator.ts`, `qaControllerAndSafety.test.ts` (17 + 4 unit tests) |
| **F4** | Live feedback | **PARTIAL** | `skeletonDrawer.test.ts` (10), `poseTrackingSurface.test.tsx`, desktop/mobile P06 E2E; live unobstructed P06 human session unverified |
| **F5** | Voice guidance | **PARTIAL** | `PatientVoiceCoach` unit + EN/HI utterance capture; physical device audible output not human-verified |
| **F6** | Rep counter and hold timer | **PASS** | `repStateMachine.test.ts` (27), `qaControllerAndSafety.test.ts`, P06 E2E hold/rep completion |
| **F7** | Pain check | **PASS** | `painSafetyAndMapping.test.ts` (10), `qaControllerAndSafety.test.ts`, E2E pre/post safety gate tests |
| **F8** | Progress screen | **PASS** | `patientExperienceFlow.test.tsx` (5), `e2e/patient-experience.spec.ts` |
| **F9** | Basic doctor view | **PASS** | `doctorWorkspaceAndAdapters.test.tsx` (3), Doctor -> Patient -> Doctor closed-loop E2E |
| **FR1** | Required joint detection | **PASS** | `poseService.test.ts`, `angleCalculator.ts`, real webcam missing-landmark gate verified |
| **FR2** | Minimum 15 FPS | **NOT VERIFIED** | Telemetry separated; physical mid-range Android inference FPS not measured |
| **FR3** | Config-driven exercise definitions | **PASS** | `exerciseConfig.test.ts` (5), `architectureBoundaries.test.ts` (4), doctor plan editor |
| **FR4** | Full valid movement cycle for reps | **PASS** | `repStateMachine.test.ts` (27), `qaControllerAndSafety.test.ts` |
| **FR5** | Feedback within 1 second | **PARTIAL** | 120ms snapshot throttle & canvas rAF; physical latency unverified |
| **FR6** | Two languages (text + voice) | **PARTIAL** | EN/HI Patient Experience verified; Doctor Portal remains English-only |
| **FR7** | Pain checks & configurable stop threshold | **PASS** | `painSafety.ts`, Doctor threshold `6` -> Patient enforcement + Pause -> Pain Stop test |
| **FR8** | Session storage & visibility | **PARTIAL** | Offline `localStorage` + Doctor table verified; WSL PostgreSQL 18 RLS 15/15; live hosted Supabase unverified |
| **FR9** | Doctor exercise management | **PASS** | Add/remove/edit rep/hold/ROM + strict `DoctorDataPort` & `demo_unvalidated` retention |

---

## 5. Physical Hardware & Hosted Cloud Unverified Items (`NOT VERIFIED`)

1. **Physical unobstructed full-arm live webcam `P05 -> P06 -> P09` completion:** Headless laptop webcam blocked at P05 due to seated framing (`LEFT_ELBOW`, `LEFT_WRIST` visibility gate worked as designed).
2. **Mid-range Android device `>= 15 FPS` inference performance (`FR2`) & audible physical EN/HI speaker check (`F5`).**
3. **Hosted Supabase live project (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) & `supabase test db` execution:** Verified against disposable local PostgreSQL 18 cluster (15/15 assertions), not live hosted Supabase Auth/PostgREST.
