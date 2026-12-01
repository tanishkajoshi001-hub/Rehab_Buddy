# RehabBuddy (`Rehab_Buddy`)

> **AI Home Rehab Coach for Fracture Recovery**  
> *A browser-based AI physiotherapy assistant that watches patients do prescribed recovery exercises through the camera, guides posture in real time on-device, and tracks recovery progress.*

---

## Current Repository Stage

All four engineering stages are integrated:
1. **Startup Foundation (`foundation/startup`)**: App shell, lazy-loaded route slots (`/`, `/tracking`, `/workbench`, `/patient`, `/doctor`), `v1.0.0` shared contracts (`src/shared/contracts/`), design tokens, accessible UI primitives, CI, and Service Worker offline asset caching (`public/sw.js`).
2. **Motion Intelligence (`feature/motion-engine`)**: Browser camera lifecycle (`src/features/camera/**`), local MediaPipe PoseLandmarker (`@mediapipe/tasks-vision` `0.10.35`, `public/models/`, `public/wasm/`), config-driven 2D joint-angle math, symmetric rep/hold finite state machine (`src/features/rehab-tracking/**`), and Motion Workbench (`/workbench`).
3. **Patient Experience (`feature/patient-experience`)**: Stateful EN/HI patient workflow (`P01–P10`), camera vs. derived-data consent separation, `0–10` VAS pain safety cutoff, SpeechSynthesis voice coach (`src/features/i18n/`), live/demo tracking bridge, and progress history (`src/features/progress/`).
4. **Doctor Portal, Offline Store & Supabase Backend (`feature/backend-doctor-release`)**: Clinician workspace (`/doctor`) for reviewing adherence/pain alerts and prescribing ROM targets, offline-first `localStorage` persistence + sync queue, and optional Supabase Auth/Postgres/RLS integration (`supabase/migrations/`).

---

## Prerequisites

- **Node.js**: v22+ (tested with v24.14.1)
- **npm**: v10+ (single package manager with committed `package-lock.json`)
- **Browser**: Modern Chromium/Edge/Firefox/Safari with webcam access for local pose testing

---

## Setup & Development Commands

```bash
# 1. Install dependencies reproducibly from package-lock.json
npm ci

# 2. Optional: configure Supabase Auth/DB (omit for offline-first & demo mode)
cp .env.example .env.local
# Apply both migrations in order to your Supabase project:
#   supabase/migrations/202612010001_initial_rehabbuddy_schema.sql
#   supabase/migrations/202612010002_harden_role_and_assignment_rls.sql
# See supabase/README.md for trusted clinician provisioning and RLS tests (supabase/tests/rls_authorization.test.sql)

# 3. Start local development server (http://localhost:3000)
npm run dev
```

### Quality, Testing & Build Commands

| Command | Purpose |
|:---|:---|
| `npm run lint` | Run ESLint across `src/**/*.{ts,tsx}` |
| `npm run typecheck` | Run TypeScript strict check (`tsc --noEmit`) |
| `npm run test` | Run Vitest unit & shell component tests |
| `npm run test:e2e` | Run Playwright headless browser tests (desktop & mobile viewports with synthetic camera stream) |
| `npm run build` | Run `tsc && vite build` to produce `dist/` |
| `npm run preview` | Preview the production `dist/` bundle locally |

---

## Documentation Index

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Stack, module map, dependency direction, routing, and contracts.
- **[MODULE_OWNERSHIP.md](MODULE_OWNERSHIP.md)** — Four-owner boundaries, branches, and exact Person 3 takeover file list.
- **[CONTRIBUTING.md](CONTRIBUTING.md)** — Branch workflow, PR checklist, and local hardware camera verification procedure.
- **[docs/contracts/README.md](docs/contracts/README.md)** — Canonical shared contracts and change process.
- **[docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)** — 3-minute hackathon demo runbook & camera recovery guide.
- **[supabase/README.md](supabase/README.md)** — RLS hardening, administrative doctor provisioning, and pgTAP security tests.
- **[docs/PRD_SUMMARY.md](docs/PRD_SUMMARY.md)** — Product requirements synthesis.
- **[docs/EXERCISES_SPEC.md](docs/EXERCISES_SPEC.md)** — Biomechanics & exercise config reference.

---

## Third-Party Libraries & Licenses

- **MediaPipe PoseLandmarker (`@mediapipe/tasks-vision`)**:
  - **Pinned Version**: `0.10.35`
  - **License**: [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) (Copyright Google LLC)
  - **Assets**: On-device WebAssembly binaries (`public/wasm/`) and model assets (`public/models/pose_landmarker_lite.task`) are distributed under the Apache License 2.0.
  - **Execution**: 100% on-device client-side inference in WebAssembly/WebGL with CPU XNNPACK fallback; zero external telemetry or video transmission.

---

## Privacy & Medical Disclaimer

- **Privacy**: Camera streams (`audio: false`) and MediaPipe pose inference run locally in the browser using local WASM and model files. No raw camera frames are uploaded or recorded.
- **Medical Advisory**: RehabBuddy is a rehabilitation support tool and does not diagnose, treat, or replace professional medical advice. Exercise plans must be approved by a qualified doctor or physiotherapist.
