# RehabBuddy — Environment Configuration Guide

## 1. Public Environment Variables (`.env.example`)

RehabBuddy uses Vite's static build-time replacement (`VITE_*`). Only **public/publishable** values may ever be assigned to `VITE_*` variables.

| Variable | Default | Required? | Purpose & Validation Rules (`src/app/config/env.ts`) |
| :--- | :--- | :--- | :--- |
| `VITE_APP_ENV` | `development` | No | Runtime mode label: `development` \| `staging` \| `production`. |
| `VITE_DEFAULT_LANGUAGE` | `en` | No | Default UI language on initial load (`en` \| `hi`). |
| `VITE_SUPABASE_URL` | `""` | Only for Cloud Mode | Project HTTPS URL (`https://<ref>.supabase.co`). Non-local hosts MUST use `https:`; HTTP is allowed strictly for `localhost` / `127.0.0.1`. |
| `VITE_SUPABASE_ANON_KEY` | `""` | Only for Cloud Mode | Public Supabase `anon` / publishable key. Startup validation decodes JWT `role` locally and actively **refuses** initialization if a `service_role` JWT is detected. |

---

## 2. Operating Modes

### A. Demo / Offline Mode (`configurationStatus: 'demo_offline'`)
Active automatically when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are both omitted.
- Starts with zero remote API calls and zero hosted Supabase dependencies.
- Displays explicit `DEMO DATA MODE` / `Offline / Demo Clinician Mode` banners across `/patient` and `/doctor`.
- Persists demo patients (`demo-patient-001`, `demo-patient-002`), exercise plans, and consented sessions locally in `localStorage` via `localOfflineStore`.
- Camera video and MediaPipe inference run 100% locally via `/wasm/*` and `/models/pose_landmarker_lite.task`.

### B. Hosted Supabase Cloud Mode (`configurationStatus: 'cloud_ready'`)
Active when both `VITE_SUPABASE_URL` (valid HTTPS) and `VITE_SUPABASE_ANON_KEY` (valid non-`service_role` public key) are provided.
- Initializes singleton browser `SupabaseClient` (`persistSession: true`, `autoRefreshToken: true`).
- Hides demo patient rosters behind Supabase clinician authentication (`Sign-In Required`).
- Rejects and surfaces `UNAUTHORIZED` (`42501`), `VALIDATION_FAILED` (`23514`), and `NETWORK_ERROR` failures without masking failed writes as cloud success.
- Queues offline/transient plan edits and consented session telemetry locally (`rehabbuddy.v1.pendingPlanSync` / `rehabbuddy.v1.pendingSessionSync`) and flushes idempotently on `window` `'online'` recovery.

### C. Partial / Misconfigured State (`configurationStatus: 'misconfigured'`)
- If only one of URL/Key is set, URL uses HTTP on a non-local domain, or a `service_role` JWT is supplied, `loadPublicAppConfig()` logs a safe warning/error **without printing the key value** and disables cloud initialization safely.

---

## 3. Secret Hygiene Rules
- **NEVER** commit `.env` or `.env.local` (`.gitignore` excludes `.env`, `.env.local`, `.env.*.local`).
- **NEVER** assign `SUPABASE_SERVICE_ROLE_KEY` to any `VITE_*` variable; administrative doctor promotion and patient-doctor assignment belong strictly to backend migrations or `service_role` Edge Functions ([supabase/README.md](../../supabase/README.md)).
- Production dependency audit (`npm audit --omit=dev`): **0 vulnerabilities**.
