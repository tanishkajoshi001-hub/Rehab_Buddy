# RehabBuddy — Release Candidate Report (Mission 13 Freeze)

- **Release Branch:** `feature/backend-doctor-release`
- **Previous Base Commit:** `abcea69` (Person 1–4 integration baseline)
- **Prior Release Commit:** `8ca0431` (Doctor portal, Supabase RLS hardening, offline sync, build-aware SW)
- **Final Verdict:** **`HACKATHON DEMO READY WITH CAVEATS`**  
  *(Not clinically validated; not a certified medical device. Local Demo/Offline PWA mode is coherent, reliable, and verified end-to-end.)*

---

## 1. Release Scope & Freeze Summary

All P0–P2 audit findings, Mission 11 QA bugs, Mission 12 deployment/security hardening, and Mission 13 demo readiness requirements are complete:
- **P0 Database Security:** Additive migration `202612010002_harden_role_and_assignment_rls.sql` + 15-assertion pgTAP suite (`supabase/tests/rls_authorization.test.sql`) verified 15/15 on a disposable WSL PostgreSQL 18 cluster (`postgres`, `authenticated`, `anon`).
- **Offline & Sync Resilience:** Dependency-injected `localOfflineStore.ts`, fixed `QuotaExceededError` memory-fallback read precedence, coalesced `pendingPlanSync` queue with reload persistence & `'online'` flush, safe Demo Reset (`resetDemoOfflineBaseline()` / `Reset Demo Data` UI button in Offline Demo mode only), and explicit `DataPortError` classification with zero demo leakage into cloud rosters.
- **PWA & Security Hardening:** Vite build plugin emits content-hashed `dist/sw.js` precaching entry/vendor/lazy `doctor` chunks, model, WASM, and active elbow SVGs while excluding all dynamic/auth/Supabase endpoints. Added `vercel.json` SPA/header/WASM config and `src/app/config/env.ts` runtime `service_role` & HTTPS guards.
- **Product QA & Responsive Polish:** Resolved `READY -> SETUP_ERROR` transition deadlock, mobile P06 sticky controls overlap, narrow mobile (`360×800`) doctor Save wrapping, mobile touch-target heights (`>= 44px`), and desktop P06 video/metrics grid overlap.

---

## 2. Final Verification Results (`task-1660`)

| Check | Result | Scope |
| :--- | :--- | :--- |
| `npm run lint` | **PASS** | `0` errors, `0` warnings (`eslint .`) |
| `npm run typecheck` | **PASS** | `0` errors (`tsc --noEmit`) |
| `npm run test` | **PASS** | **21 files, 155 tests passed**, `0` failed, `0` skipped (`vitest run`) |
| `npm run build` | **PASS** | Built `dist/` in `6.62s` (`dist/sw.js` `2.80 kB`, `index-D5lhhT31.js` `469.57 kB`, lazy `doctor-Ce1Vx3a-.js` `22.68 kB`) |
| `npx playwright test --reporter=list` | **PASS** | **32 passed (`28.9s`)** across `desktop-chrome` & `mobile-chrome` (synthetic video / `?mock=1` + cold offline PWA + 9 demo screenshots) |
| `npm audit --omit=dev` | **PASS** | **0 vulnerabilities** (4 dev-only advisories in Vitest tooling) |
| WSL PostgreSQL 18 RLS | **PASS** | **15/15** assertions + positive Doctor CRUD (executed in ephemeral local cluster; `.sql` files unchanged since run) |

---

## 3. Clean-Checkout Verification & Change Control

- Clean checkout workflow: `npm ci && npm run build && npm run preview -- --port 4173 --host` starts cleanly with zero `.env.local` secrets required.
- Selective staging excludes untracked local user artifacts (`*.pdf`, `*.zip`, unused `public/demo-exercises/shoulder-forward-raise.svg`).
- Zero secrets (`eyJhbGci`, `SUPABASE_SERVICE_ROLE`) in source or `dist/assets/*.js`.
- **No direct commits to `main`, no merges, no force-pushes, and no unauthorized production deployments executed.**

---

## 4. Remaining Unverified Caveats (`NOT VERIFIED`)

1. **Hosted Supabase project execution** (`.env.local`, `supabase test db`, Auth redirects, live cloud DB writes).
2. **Physical mid-range Android `>= 15 FPS` inference benchmark (`FR2`)** and **audible physical speaker verification (`F5`)**.
3. **Physical unobstructed full-arm webcam session through `P05 -> P06 -> P09`** (manual presentation checklist documented in [HACKATHON_DEMO_RUNBOOK.md](../demo/HACKATHON_DEMO_RUNBOOK.md)).
4. **Clinical validation:** All exercise targets retain `demo_unvalidated` and require qualified clinician approval before clinical use.
