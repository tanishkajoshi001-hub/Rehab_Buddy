# RehabBuddy — 3-Minute Hackathon Demo Guide & Troubleshooting Runbook

> **Important Clinical Disclaimer:** All default angle targets (`startRangeDeg`, `targetRangeDeg`, `toleranceDeg`), hold durations, rep goals, and pain cutoffs (`7/10`) are marked `demo_unvalidated` for hackathon demonstration only. RehabBuddy is an assistive tool and is not clinically validated or a substitute for medical care.

---

## 1. Environment & Demo Setup
- **Offline / Demo Mode (default when `.env.local` is omitted):**
  ```bash
  npm ci
  npm run build
  npm run preview -- --port 4173 --host
  ```
  - Patient App: `http://localhost:4173/patient` (`demo-patient-001`, sample elbow rehab plan)
  - Doctor Portal: `http://localhost:4173/doctor` (labeled `Offline / Demo Clinician Mode`)
  - Motion Workbench: `http://localhost:4173/workbench` (live joint telemetry diagnostics)
  - Simulator fallback (if camera is absent/blocked on stage): `http://localhost:4173/patient?mock=1`

- **Camera Placement & Lighting Checklist (for live pose tracking):**
  1. Place laptop/phone at chest height **1.5–2 meters** back so shoulder, elbow, and wrist fit clearly inside the frame.
  2. Use strong **frontal lighting**; avoid windows or bright lamps directly behind the user.
  3. Keep the exercising left arm (`LEFT_SHOULDER -> LEFT_ELBOW -> LEFT_WRIST`) unobstructed.

---

## 2. Three-Minute Presentation Script

### Segment 1 — Accessibility & Clinical Gap (0:00 – 0:30)
- **Talking Point:** Post-fracture patients like Ramesh (58, rural distal radius fracture, 40 km from clinic) risk joint stiffness because clinicians have no visibility into home physiotherapy form, rep compliance, or pain spikes.
- **Screen:** Start on `http://localhost:4173/` showing the **100% On-Device Processing** banner and zero external network activity.

### Segment 2 — Guided Patient Flow & Real-Time Coaching (0:30 – 2:00)
- Open `http://localhost:4173/patient` (or `?mock=1` if stage lighting/camera fails).
- **P01–P02:** Toggle **English ↔ हिंदी**, walk through the welcome notice, and grant **On-Device Camera Consent** + optional **Derived Summary Storage** (point out raw video is never uploaded).
- **P03–P04:** Show the read-only clinician-assigned elbow plan (`Elbow Flexion-Extension` & `Elbow Isometric Hold`, labeled `Demo — Unvalidated`). Demonstrate the **0–10 Pain Safety Gate**: show how selecting `>= 7` immediately blocks exercise start and prompts to contact the doctor; then select `2` to continue.
- **P05–P06:** Start Camera Setup -> verify green readiness -> press **Begin Exercise**:
  - Intentionally stop short of the target angle -> show the **Red skeleton feedback** and throttled EN/HI voice cue.
  - Complete a full extension (`145–180°`) -> flexion target (`50–75°`) -> return cycle -> show the rep counter increment (`1 / 10`) ONLY upon completing the full biomechanical cycle.
- **P07–P09:** Finish/stop -> enter post-session pain `3` -> show saved Session Summary -> view **Progress History** chart & table.

### Segment 3 — Clinician Oversight & Sync (2:00 – 2:30)
- Navigate to `http://localhost:4173/doctor`.
- Show **Ramesh Verma (Demo Patient)** and **Anita Nair (Demo Patient)**, high-pain alert badges (`safety_stop_pain`), and adherence history.
- Lower `Pain Cutoff` from `7` to `5`, optionally add `Elbow Gentle Flexion (Low-ROM Demo)`, note `Demo Unvalidated` status, click **Save Assigned Plan**, and switch back to `/patient` to show the updated `5/10` threshold immediately enforced.

### Segment 4 — Privacy, On-Device AI & Security (2:30 – 3:00)
- Highlight: zero raw video/images leave the browser (`MediaPipe 0.10.35` local WASM + `pose_landmarker_lite.task` cached via built Service Worker for offline use), bilingual Hindi/English support (`en-IN` / `hi-IN`), `>= 48px` touch targets, Supabase RLS row-level assignment isolation (`202612010002_harden_role_and_assignment_rls.sql`), and clinician authority over every prescribed target.

---

## 3. Recovery From Camera Failures During Demo
1. **Browser denies or locks webcam:** Click **Retry Setup**, or inspect browser camera permissions for `localhost:4173`. Ensure Zoom/Teams/OBS is not locking `Integrated Camera`.
2. **Low-light / frame occluded (`Areas not clearly visible: LEFT_ELBOW, LEFT_WRIST`):** Step back 1.5–2 m and face a frontal light source, or use the built-in **Switch to Demo Simulator** button (or `/patient?mock=1`) to demonstrate the state machine & patient UI cleanly without stalling.
3. **Manual Physical Full-Arm Verification (Post-Demo QA):**
   1. Open `http://localhost:4173/patient` (no `?mock=1`) on desktop or mid-range Android with good frontal lighting.
   2. Position entire left upper limb in view until **Start Exercise** enables.
   3. Execute full elbow flex/extend cycles (`10` reps) and a `3s` isometric hold, test **Pause/Resume** and blocking camera view (`TRACKING_DEGRADED` -> freeze), then inspect saved record on `/doctor` and telemetry FPS on `/workbench`.
