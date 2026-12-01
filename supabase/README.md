# RehabBuddy Supabase Migrations, Security & Provisioning

## 1. Migrations
Apply migrations strictly in timestamp order:
1. `supabase/migrations/202612010001_initial_rehabbuddy_schema.sql` — base tables (`profiles`, `patient_plans`, `session_records`), indexes, consent constraints, and initial policies.
2. `supabase/migrations/202612010002_harden_role_and_assignment_rls.sql` — role escalation lock (`profiles_insert_self_patient`, immutability triggers), non-exposed `private` schema helpers (`is_authenticated_doctor()`, `is_assigned_doctor_for_patient(uuid)`), and assignment-scoped policies for `patient_plans` and `session_records`.

## 2. Trusted Administrative Doctor & Assignment Provisioning
Client applications ship **only** `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` (`src/shared/adapters/supabaseClient.ts`). Never expose `SUPABASE_SERVICE_ROLE_KEY` in client bundles or frontend `.env*` files.

Clinician accounts and initial patient-to-doctor assignments MUST be provisioned exclusively via a trusted administrative path (`service_role` Edge Function, Supabase Dashboard SQL Editor, or CI migration executed as database owner/`postgres`):

1. **Create authenticated clinician identity in `auth.users`:**
   - Invite or create the clinician via Supabase Auth Admin API (`supabase.auth.admin.createUser` / dashboard invite).
2. **Promote clinician profile administratively (`postgres` / `service_role` context only):**
   ```sql
   INSERT INTO public.profiles (id, role, display_name, assigned_doctor_id)
   VALUES ('<DOCTOR_AUTH_USER_UUID>', 'doctor', 'Dr. Example Name', NULL)
   ON CONFLICT (id) DO UPDATE
     SET role = 'doctor',
         display_name = EXCLUDED.display_name,
         assigned_doctor_id = NULL;
   ```
3. **Bind a patient to an assigned doctor administratively:**
   - Normal patient self-signup (`profiles_insert_self_patient`) only permits `role = 'patient'` and `assigned_doctor_id IS NULL`.
   - Clinic onboarding staff / server workflow links the patient to their treating doctor:
   ```sql
   UPDATE public.profiles
   SET assigned_doctor_id = '<DOCTOR_AUTH_USER_UUID>'
   WHERE id = '<PATIENT_AUTH_USER_UUID>'
     AND role = 'patient';
   ```
   Client `authenticated` sessions are blocked by both column-level `GRANT UPDATE (display_name)` and `private.enforce_profile_immutability()` from modifying `role` or `assigned_doctor_id`.

## 3. Running Database Authorization Regression Tests
Adversarial RLS tests live in `supabase/tests/rls_authorization.test.sql`:
```bash
supabase test db
```
If executing against a standalone PostgreSQL 18 instance with `psql`, ensure `anon`, `authenticated`, `service_role` roles, `auth.users`, `auth.uid()`, and `pgtap` (or equivalent TAP assertion helpers) are present inside an isolated temporary database.
