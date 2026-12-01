# RehabBuddy — Security, Architecture & Offline Reliability Remediation Report

- **Branch:** `feature/backend-doctor-release`
- **Base HEAD:** `abcea69` (`Merge pull request #4 from tanishkajoshi001-hub/feature/patient-experience`)
- **Status:** Remediations Implemented & Locally Verified (Do Not Merge/Push Without Live Postgres & Physical Device Runs)

---

## 1. Pre-Remediation State Summary

Prior to remediation on `feature/backend-doctor-release`:
- Initial schema migration `supabase/migrations/202612010001_initial_rehabbuddy_schema.sql` exposed a client role self-escalation and Broken Object Level Authorization (BOLA) flaw (`profiles_insert_self` lacked role/doctor-assignment constraints; `patient_plans` and `session_records` RLS policies failed to enforce `profiles.assigned_doctor_id = auth.uid()`).
- `src/shared/adapters/localOfflineStore.ts` imported feature internals (`mockPatientDataPort.ts`, `exercises.ts`), violating layer boundaries.
- `HybridDoctorDataPort.savePatientPlan()` failed to inspect Supabase `{ error }` and caught exceptions silently; `listPatients()` fell back to demo patient rows on empty/errored queries; `DoctorWorkspacePage` depended on concrete `HybridDoctorDataPort` and instantiated `createPatientDataPort()`.
- `localOfflineStore.ts` lost writes on `QuotaExceededError` because `readJson()` read stale `localStorage` instead of newer `memoryFallback`.
- `public/sw.js` omitted Vite-hashed JS/CSS chunks (`doctor-*.js`) and used a generic `res.type === 'basic'` catch-all cache.
- `DoctorWorkspacePage.handleAddExercise()` auto-assigned `clinicianReviewStatus: 'reviewed'`, and `SHOULDER_FORWARD_RAISE_REP` created a body-region mismatch with the Elbow & Forearm Rehabilitation copy.

---

## 2. Implemented Remediations

### P0 — Supabase RLS Hardening & Adversarial SQL Test Suite
- Added additive migration [`supabase/migrations/202612010002_harden_role_and_assignment_rls.sql`](../../supabase/migrations/202612010002_harden_role_and_assignment_rls.sql):
  - Sets `profiles.role` default to `'patient'`.
  - Replaces `profiles_insert_self` with `profiles_insert_self_patient` enforcing `(select auth.uid()) = id AND role = 'patient' AND assigned_doctor_id IS NULL`.
  - Adds non-exposed `private` schema with `SECURITY DEFINER`, `SET search_path = ''`, and `REVOKE ALL FROM PUBLIC, anon` helpers: `private.is_authenticated_doctor()` and `private.is_assigned_doctor_for_patient(uuid)` derived strictly from `(select auth.uid())`.
  - Installs immutability triggers preventing `anon`/`authenticated` sessions from altering `profiles.role`, `profiles.assigned_doctor_id`, `patient_plans.patient_id`, or `patient_plans.doctor_id`.
  - Enforces explicit doctor-patient assignment across `patient_plans` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) and `session_records` (`SELECT`), blocking cross-patient plan spoofing.
- Added 15-assertion pgTAP regression test suite [`supabase/tests/rls_authorization.test.sql`](../../supabase/tests/rls_authorization.test.sql) covering all 10 required adversarial scenarios across Patient A, Patient B, Patient C, Doctor A, Doctor B, and `anon`.
- **Execution verification (PostgreSQL 18 disposable local cluster):** Executed both migrations sequentially (`0001` then `0002`), positive assigned-doctor CRUD checks, catalog ACL inspections (`pg_proc`, `pg_namespace`, `pg_policies`), and all 15 TAP assertions in `supabase/tests/rls_authorization.test.sql` (`# Looks like you passed all 15 tests of 15.`) on an isolated WSL Ubuntu PostgreSQL 18 cluster using Supabase `anon`/`authenticated`/`service_role` roles, `auth.uid()` / `request.jwt.claims`, and SQL TAP assertion shims.
- **Remaining cloud gap:** Execution against a hosted Supabase project / Supabase CLI `supabase test db` runtime (`.env.local` and Docker daemon unavailable locally) remains **NOT VERIFIED**.

### P1 — Architecture Boundary & Doctor Contract Fixes
- Removed all `src/features/**` imports from [`src/shared/adapters/localOfflineStore.ts`](../../src/shared/adapters/localOfflineStore.ts) and replaced them with composition-root dependency injection (`registerOfflineSeedProvider()`), wired in [`src/app/offline/registerAppOfflineSeeds.ts`](../../src/app/offline/registerAppOfflineSeeds.ts), [`src/app/providers/AppProviders.tsx`](../../src/app/providers/AppProviders.tsx), and [`src/main.tsx`](../../src/main.tsx).
- Added ESLint `no-restricted-imports` rule in [`eslint.config.js`](../../eslint.config.js) banning `src/shared/**` from importing `features`.
- Added `getPatientPlan(patientId)`, typed save results (`DoctorPlanSaveResult`), and sync flush methods to [`DoctorDataPort`](../../src/shared/contracts/doctor.ts); implemented them across both `DemoDoctorDataPort` and `HybridDoctorDataPort`; updated [`DoctorWorkspacePage.tsx`](../../src/features/doctor/DoctorWorkspacePage.tsx) to depend strictly on `DoctorDataPort`.

### P1 — Cloud Error Surfacing, Demo Isolation & Quota Store Reliability
- Updated [`rehabDataPorts.ts`](../../src/shared/adapters/rehabDataPorts.ts) with typed `DataPortError` classification (`UNAUTHORIZED`, `VALIDATION_FAILED`, `NETWORK_ERROR`, `DATABASE_ERROR`), explicit `{ data, error }` inspection, permanent-error rejection without silent queueing, strict `session.user.id` scoping, and removal of demo patient fallbacks when Supabase is configured or authenticated.
- Added idempotent per-patient coalesced `pendingPlanSync` queueing in `localOfflineStore.ts` + automatic `window.addEventListener('online', ...)` flushing in both `DoctorWorkspacePage.tsx` and `PatientExperiencePage.tsx`.
- Fixed `readJson` / `writeJson` precedence in `localOfflineStore.ts` via injectable `configureOfflineStorage()`, volatile-key tracking (`isOfflineStorageVolatile()`), and user-visible warnings in both portals when `QuotaExceededError` falls back to non-durable memory.

### P1 — Build-Aware Service Worker & Strict Privacy Allowlist
- Added `rehabBuddyServiceWorkerPlugin()` in [`vite.config.ts`](../../vite.config.ts) that gathers Vite's emitted `.js`/`.css` bundles (entry + vendor + lazy `doctor-*.js`) and `public/` assets (`/models/*`, `/wasm/*`, `/demo-exercises/*`), computes a SHA-256 build cache key (`rehabbuddy-offline-<hash>`), and emits `dist/sw.js`.
- Removed generic `res.type === 'basic'` fallback caching from [`public/sw.js`](../../public/sw.js) and the emitted script; added `STATIC_ALLOWLIST` + explicit path/header/query filtering excluding `/rest/`, `/auth/`, `/storage/`, `/api/`, `Authorization` headers, and token query params.

### P2 — Clinical Review Flag & Body-Region Consistency
- Fixed `DoctorWorkspacePage.handleAddExercise()` to preserve `clinicianReviewStatus: 'demo_unvalidated'` until an explicit clinician portal review toggle is performed; clarified label (`Config Reviewed (Portal)` vs `Demo Unvalidated`) alongside persistent disclaimer alerts.
- Replaced `shoulder_forward_raise_rep` with `elbow_gentle_flexion_rep` (`ELBOW_GENTLE_FLEXION_REP`) across [`exercises.ts`](../../src/features/rehab-tracking/config/exercises.ts), [`en.ts`](../../src/features/i18n/en.ts), and [`hi.ts`](../../src/features/i18n/hi.ts) so the 3-exercise catalog consistently aligns with **Elbow & Forearm Rehabilitation** (`LEFT_SHOULDER -> LEFT_ELBOW -> LEFT_WRIST`).

---

## 3. Original PRD Traceability Matrix

| ID | Original PRD Requirement | Implementation Owner & Modules | Verification Evidence | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **F1** | Camera pose detection | `src/features/camera/`, `src/features/pose/` | `cameraService.test.ts` (13), `poseService.test.ts` (9), `e2e/camera-pose.spec.ts` (10 synthetic E2E tests) | **PARTIAL** (synthetic cam E2E passes; mid-range Android unverified) |
| **F2** | Exercise library | `src/features/rehab-tracking/config/exercises.ts`, `AssignedPlanScreen.tsx` | 3 elbow/forearm demos (`demo_unvalidated`), `exerciseConfig.test.ts` (5), `architectureBoundaries.test.ts` | **PASS** |
| **F3** | Posture check | `angleCalculator.ts`, `formEvaluator.ts`, `poseService.ts` | `angleCalculator.test.ts` (17), `motionWorkbench.test.ts` (10) | **PASS** (unit/synthetic) |
| **F4** | Live feedback | `skeletonDrawer.ts`, `ActiveExerciseScreen.tsx` | `skeletonDrawer.test.ts` (10), `poseTrackingSurface.test.tsx` (2), `patientLiveCameraBridge.test.tsx` (1) | **PARTIAL** (live P06 webcam session not verified end-to-end) |
| **F5** | Voice guidance | `src/features/i18n/voiceCoach.ts` | `patientWorkflowAndVoice.test.ts` (4); Chromium `getVoices()` + headless speak check | **PARTIAL** (audible physical device playback not human-verified) |
| **F6** | Rep counter and hold timer | `RepStateMachine.ts`, `rehabTrackingController.ts`, `ActiveExerciseScreen.tsx` | `repStateMachine.test.ts` (27), `patientExperienceFlow.test.tsx` | **PASS** (unit/mocked) |
| **F7** | Pain check | `painSafety.ts`, `PreSessionPainScreen.tsx`, `PostSessionPainScreen.tsx` | `painSafetyAndMapping.test.ts` (10), `e2e/patient-experience.spec.ts` | **PASS** |
| **F8** | Progress screen | `ProgressScreen.tsx`, `progressUtils.ts`, `SessionSummaryScreen.tsx` | `patientExperienceFlow.test.tsx` (5), `e2e/patient-experience.spec.ts` (4) | **PASS** |
| **F9** | Basic doctor view | `DoctorWorkspacePage.tsx`, `rehabDataPorts.ts` | `doctorWorkspaceAndAdapters.test.tsx` (3), `e2e/doctor-workspace.spec.ts` (2) | **PASS** (offline/mocked E2E; cloud RLS unverified) |
| **FR1** | Required body-joint detection | `poseService.ts`, `angleCalculator.ts` (`resolveConfiguredTriplet`) | `poseService.test.ts`, `angleCalculator.test.ts` | **PASS** (unit/synthetic) |
| **FR2** | Minimum 15 FPS | `rehabTrackingController.ts` (`inferenceFps`, `cameraFps`) | Telemetry separation implemented; no physical mid-range Android test | **NOT VERIFIED** |
| **FR3** | Configuration-driven exercise definitions | `exercises.ts`, `validateExerciseDefinition`, JSON `assigned_exercises` | `exerciseConfig.test.ts` (5), `DoctorWorkspacePage.tsx` validation | **PASS** |
| **FR4** | Complete valid movement cycle for repetition counting | `RepStateMachine.ts` | `repStateMachine.test.ts` (27) | **PASS** |
| **FR5** | Feedback within one second | `rehabTrackingController.ts` (`SNAPSHOT_THROTTLE_MS = 120`), frame-rate skeleton canvas | `motionWorkbench.test.ts`, controller design inspection | **PARTIAL** (physical latency unverified) |
| **FR6** | Two languages for text and voice | `src/locales/`, `src/features/i18n/` (`en`, `hi`), `voiceCoach.ts` | `e2e/patient-experience.spec.ts`, `e2e/camera-pose.spec.ts` (UI copy EN/HI); Doctor portal EN-only | **PARTIAL** |
| **FR7** | Pre/post pain checks and configurable stop threshold | `painSafety.ts`, `DoctorWorkspacePage.tsx` | `painSafetyAndMapping.test.ts`, `e2e/doctor-workspace.spec.ts` | **PASS** |
| **FR8** | Session results stored and shown to patient and assigned doctor | `localOfflineStore.ts`, `rehabDataPorts.ts`, `202612010002_harden_role_and_assignment_rls.sql` | `offlineStoreAndSync.test.ts` (6); live Supabase DB unverified | **PARTIAL** |
| **FR9** | Doctor can assign, change and remove exercises | `DoctorWorkspacePage.tsx`, `DoctorDataPort` | `doctorWorkspaceAndAdapters.test.tsx` (3), `e2e/doctor-workspace.spec.ts` (2) | **PASS** |
| **NFR-1** | Privacy (no raw video upload, strict SW cache exclusion) | `privacy.test.ts`, `public/sw.js`, `vite.config.ts`, `consent_required` SQL constraint | `privacy.test.ts` (2), `e2e/camera-pose.spec.ts`, `e2e/offline-pwa.spec.ts` (2) | **PASS** |
| **NFR-2** | Offline resilience & build-aware chunk precaching | `vite.config.ts` SW plugin, `localOfflineStore.ts`, `rehabDataPorts.ts` | `offlineStoreAndSync.test.ts` (6), `e2e/offline-pwa.spec.ts` (`/` + `/patient` + lazy `/doctor` offline) | **PASS** |

---

## 4. Verification Results & Unverified Environmental Gates

- **ESLint (`npm run lint`):** Passed (`0` errors, `0` warnings).
- **Typecheck (`npm run typecheck`):** Passed (`0` errors).
- **Vitest (`npm run test`):** Passed — **19 test files, 144 tests passed**, `0` failed, `0` skipped.
- **Production Build (`npm run build`):** Passed (`tsc && vite build`), emitted `dist/sw.js` (`2.85 kB`), lazy `dist/assets/doctor--IMk4Jyl.js` (`21.94 kB`), `dist/assets/index-B5lHhP6O.js` (`468.24 kB`), and `dist/assets/index-D0Nc7BPe.css` (`36.74 kB`).
- **Playwright E2E (`npx playwright test --reporter=list`):** Passed — **18 tests passed (`25.9s`)** across `desktop-chrome` and `mobile-chrome`, including offline cold navigation to `/patient` and never-visited `/doctor`.

### Explicitly Unverified (Environmental Limitations)
1. **Live Postgres / Supabase RLS execution (`supabase/tests/rls_authorization.test.sql`):** No `supabase` CLI, `psql`, `.env.local`, or active Docker daemon is available locally.
2. **Physical mid-range Android device `>= 15 FPS` inference (FR2)** and **audible EN/HI physical speaker output (F5)**.
3. **Full-arm physical webcam end-to-end session (`P05 -> P06 -> P09`):** Requires physical user framing (`LEFT_SHOULDER`, `LEFT_ELBOW`, `LEFT_WRIST` unobstructed).
