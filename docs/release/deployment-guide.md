# RehabBuddy — Deployment Guide

## 1. Prerequisites
- **Node.js:** v22+ (verified on v24.14.1) & **npm** v10+
- **HTTPS Hosting:** Browsers require a secure context (`https://` or `http://localhost`) for `navigator.mediaDevices.getUserMedia()` and Service Worker registration (`/sw.js`).
- **Hosting Config Included:** [`vercel.json`](../../vercel.json) configures Vite build settings, SPA fallback rewrites, security headers, WASM MIME types, and Service Worker cache control.

---

## 2. Frontend Build & Local Verification

```bash
# 1. Clean dependency install from lockfile
npm ci

# 2. Configure environment (skip or keep empty for Demo/Offline PWA mode)
cp .env.example .env.local

# 3. Execute full local verification gate
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright test --reporter=list

# 4. Preview production build locally over localhost:4173
npm run preview -- --port 4173 --host
```

- **Build Output Directory:** `dist/`
  - Contains `index.html`, build-generated `sw.js`, hashed JS/CSS under `dist/assets/`, local MediaPipe model (`dist/models/pose_landmarker_lite.task`), WASM runtime (`dist/wasm/*`), and SVG visuals (`dist/demo-exercises/*`).

---

## 3. Vercel Deployment Procedure (Controlled Hosting)

1. **Create Vercel Project** targeting repository root (`buildCommand`: `npm run build`, `outputDirectory`: `dist`, auto-detected by `vercel.json`).
2. **Verify `vercel.json` rules applied:**
   - **SPA Fallback:** Rewrites non-asset routes (`/patient`, `/doctor`, `/workbench`, etc.) to `/index.html`.
   - **Service Worker Freshness:** `/sw.js` and `/index.html` serve `Cache-Control: no-cache, no-store, must-revalidate` so clients always fetch new cache manifests after deployment.
   - **Static Asset & WASM Delivery:** `/assets/*` serves immutable long-lived caches; `/wasm/*.wasm` serves `Content-Type: application/wasm`; `/models/*` caches 7 days cleanly.
   - **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.
3. **Configure Vercel Environment Variables (Cloud Mode only):**
   - Set `VITE_APP_ENV=production`, `VITE_DEFAULT_LANGUAGE=en`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` (public key only).
   - For Demo/Offline Hackathon deployment, omit `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## 4. Supabase Database Setup (Cloud Mode Only)

1. **Apply schema & RLS migrations strictly in order** (via Supabase CLI `supabase db push` or SQL Editor on staging/production project):
   1. `supabase/migrations/202612010001_initial_rehabbuddy_schema.sql`
   2. `supabase/migrations/202612010002_harden_role_and_assignment_rls.sql`
2. **Run security regression tests** before promoting to production:
   - Execute `supabase/tests/rls_authorization.test.sql` (`supabase test db` in local Docker / staging CI).
3. **Configure Supabase Auth Redirect URLs:**
   - Add your deployed Vercel origin (`https://<your-app>.vercel.app/**` and `http://localhost:4173/**`) under **Authentication → URL Configuration**.
4. **Provision clinician accounts & assign patients administratively** following [supabase/README.md](../../supabase/README.md) (`postgres` / `service_role` server-side only).
