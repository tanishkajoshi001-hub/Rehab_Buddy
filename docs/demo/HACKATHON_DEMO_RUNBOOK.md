# RehabBuddy — Final Hackathon Demo Runbook (3-Minute Presentation)

> **Medical Disclaimer:** RehabBuddy is an assistive guidance aid supporting a clinician-prescribed exercise plan and does not diagnose fractures or replace medical care. All default catalog parameters are explicitly marked `demo_unvalidated`.

---

## 1. Deterministic Demo Environment & Setup

- **Demo Mode Guarantee:** Omit `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or leave `.env.local` absent) so RehabBuddy starts deterministically in `Offline / Demo Mode` (`DEMO DATA MODE` / `Offline / Demo Clinician Mode`), isolating all demo records locally from any hosted Supabase project.
- **Seeded Fictional Personas & Baseline:**
  - `demo-patient-001`: **Ramesh Verma (Demo Patient)** — pain threshold `7/10`, `2` exercises (`Elbow Flexion-Extension` 10 reps + `Elbow Isometric Hold` 3s), `2` reproducible completed sessions.
  - `demo-patient-002`: **Anita Nair (Demo Patient)** — pain threshold `6/10`, `1` exercise, `1` safety-stop pain session (`1 Alert`).
  - Demo clinician: `demo-doctor-001` (`Offline / Demo Clinician Mode`).
- **Start Commands:**
  ```bash
  npm ci
  npm run build
  npm run preview -- --port 4173 --host
  ```
- **Safe Demo Reset (Before Rehearsal or Second Demo Take):**
  - Open `http://localhost:4173/doctor` and click **Reset Demo Data** (`doctor-reset-demo-button`).
  - **Isolation safety:** The reset button renders **only** in offline demo mode (`!cloudConfigured && !authUserId`) and resets strictly the 3 local demo fixture keys (`rehabbuddy.v1.plans`, `rehabbuddy.v1.sessions`, `rehabbuddy.v1.patients`) without touching Supabase auth keys (`sb-*`), user accounts, or remote cloud rows.

---

## 2. Recommended Exercise & Physical Camera Setup

- **Recommended Primary Live Demo Exercise:** `Elbow Flexion-Extension (Rep Mode)` (`elbow_flexion_extension_rep`, `LEFT_SHOULDER -> LEFT_ELBOW -> LEFT_WRIST`, `145–180°` extended start → `50–75°` flexion target, `±10°` tolerance, `10` reps; fallback simulation mode available cleanly at `?mock=1`).
- **Pre-Stage Camera Placement Checklist:**
  1. Place laptop/phone at **chest/table height** on a steady surface (`1.5–2 m` distance).
  2. Ensure **frontal light** facing the subject (avoid window backlight silhouettes).
  3. Frame the entire left arm unobstructed: **shoulder (`LEFT_SHOULDER`), elbow (`LEFT_ELBOW`), and wrist (`LEFT_WRIST`)**.
  4. Verify P05 readiness banner turns green before pressing **Begin Exercise**.
- **Voice Check Samples (`PatientVoiceCoach`):**
  - **English (`en-IN`):** `"Adjust your arm position."` (`Microsoft Heera - English (India)` captured in headless Chromium).
  - **Hindi (`hi-IN`):** `"अपनी बांह की स्थिति ठीक करें।"` (`Microsoft Hemant - Hindi (India)` captured in headless Chromium).
  - **Manual Pre-Stage Step:** Confirm speaker volume and audible clarity on the presentation laptop/phone before going live (automated Playwright verifies utterance dispatch only, not physical speaker hardware audio).

---

## 3. Exact 3-Minute Demo Sequence

### Part 1 — Rehabilitation Problem (0:00 – 0:30)
- Explain fracture recovery follow-up gaps for rural/busy patients (missed home reps, compensatory form, no clinician visibility).
- Show `http://localhost:4173/` privacy banner confirming **100% On-Device Processing**.

### Part 2 — Patient Demonstration (0:30 – 2:00)
1. Open `http://localhost:4173/patient` (use `?mock=1` ONLY if physical lighting/camera fails; never disguise simulated mode as real tracking).
2. **P01:** Show **English ↔ हिंदी** switching and continue through Welcome notice.
3. **P02:** Highlight separated **On-Device Camera Notice** vs. optional **Derived Summary Storage** consent.
4. **P03:** Select today's assigned **Elbow Flexion-Extension (Demo)** (note `Demo — Unvalidated` badge).
5. **P04:** Demonstrate **0–10 Pain Safety Gate** (`>= threshold` blocks start cleanly with Contact Doctor guidance; select `2` to proceed).
6. **P05:** Start camera setup -> confirm landmarks / visibility gate passes -> press **Begin Exercise**.
7. **P06 (Active Session):**
   - Stop mid-way short of target -> show **Red skeleton / `Form: Needs Adjustment`** and EN/HI corrective guidance.
   - Perform full extension → `50–75°` flexion dwell → return cycle -> show **Rep counter increment cleanly to `1 / 10`** (`Elbow Isometric Hold` also demonstrates live monotonic hold timer accumulation).
   - Finish or complete goal -> enter post-session pain `3` on **P07** -> review **P08 Session Summary** & **P09 Progress History**.

### Part 3 — Doctor Workspace (2:00 – 2:30)
- Navigate to `http://localhost:4173/doctor`.
- Show **Ramesh Verma (Demo Patient)** and **Anita Nair (Demo Patient)** (`1 Alert`), adherence %, and the just-completed session row.
- Modify `Pain Cutoff` (e.g., `7 -> 5`) or rep goal, note `Demo Unvalidated` safety flag, click **Save Assigned Plan**, and switch back to `/patient` showing consistent data sync.

### Part 4 — Impact, Privacy & Clinical Safety (2:30 – 3:00)
- Emphasize: on-device MediaPipe WASM/model inference (`zero external video/frame transmission`), EN/HI bilingual text & voice, clinician authority over every prescribed target, hard pain-stop gate (`Pause -> Safety Stop` cannot be bypassed), and explicit assistive disclaimer.

---

## 4. Genuine Demo Screenshots Index (`test-results/demo-screenshots/`)

*All UI screenshots below were captured cleanly from Playwright (`e2e/demo-screenshots.spec.ts`) during full P01–P09 + `/doctor` runs:*
- `01-welcome-language.png` — P01 bilingual welcome & medical disclaimer (`Demo Data Mode` banner active)
- `02-patient-plan.png` — P03 clinician-assigned read-only plan (`demo_unvalidated`)
- `03-demo-sim-camera-setup.png` — P05 camera setup *(captured in Demo Simulator mode)*
- `04-demo-sim-active-exercise.png` — P06 active tracking layout *(captured in Demo Simulator mode)*
- `05-demo-sim-feedback-incorrect.png` — P06 corrective out-of-range feedback badge *(Demo Simulator)*
- `06-demo-sim-feedback-correct.png` — P06 valid rep increment `1 / 10` *(Demo Simulator)*
- `07-demo-sim-session-summary.png` — P08 saved session summary *(Demo Simulator)*
- `08-demo-sim-patient-progress.png` — P09 cumulative progress chart & table *(Demo Simulator)*
- `09-demo-doctor-workspace.png` — `/doctor` clinician workspace & plan editor *(Offline Demo Mode)*
