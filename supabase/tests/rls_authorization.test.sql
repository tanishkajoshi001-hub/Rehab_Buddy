-- RehabBuddy Adversarial RLS Security Regression Tests (pgTAP)
-- Execute with `supabase test db` once local Supabase / Docker Postgres is running.
-- Covers all 10 required adversarial scenarios across Patient A, Patient B, Doctor A, Doctor B, and anon.

BEGIN;

SELECT plan(15);

-- Fixed UUID fixtures
-- Patient A -> assigned to Doctor A
-- Patient B -> assigned to Doctor B
-- Attacker Patient C -> unassigned patient attempting self-signup/escalation
CREATE TEMP TABLE _test_ids (
  doc_a uuid,
  doc_b uuid,
  pat_a uuid,
  pat_b uuid,
  pat_c uuid
);

INSERT INTO _test_ids VALUES (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555'
);

-- Provision auth.users & administrative profile assignments as postgres/service_role
INSERT INTO auth.users (id, email)
SELECT doc_a, 'doc_a@clinic.test' FROM _test_ids
UNION ALL SELECT doc_b, 'doc_b@clinic.test' FROM _test_ids
UNION ALL SELECT pat_a, 'pat_a@patient.test' FROM _test_ids
UNION ALL SELECT pat_b, 'pat_b@patient.test' FROM _test_ids
UNION ALL SELECT pat_c, 'pat_c@patient.test' FROM _test_ids;

INSERT INTO public.profiles (id, role, display_name, assigned_doctor_id)
SELECT doc_a, 'doctor', 'Doctor A', NULL::uuid FROM _test_ids
UNION ALL SELECT doc_b, 'doctor', 'Doctor B', NULL::uuid FROM _test_ids
UNION ALL SELECT pat_a, 'patient', 'Patient A', doc_a FROM _test_ids
UNION ALL SELECT pat_b, 'patient', 'Patient B', doc_b FROM _test_ids;

INSERT INTO public.patient_plans (id, patient_id, doctor_id, pain_stop_threshold, assigned_exercises)
SELECT
  'aaaa0000-0000-4000-8000-000000000001'::uuid,
  pat_a,
  doc_a,
  7,
  '[]'::jsonb
FROM _test_ids
UNION ALL
SELECT
  'bbbb0000-0000-4000-8000-000000000002'::uuid,
  pat_b,
  doc_b,
  6,
  '[]'::jsonb
FROM _test_ids;

INSERT INTO public.session_records (
  id, patient_id, exercise_id, started_at, ended_at,
  reps_completed, rep_goal, hold_completed_ms, hold_goal_ms,
  accuracy_percent, pain_before, pain_after,
  derived_data_consent_granted, derived_data_consent_at,
  stop_reason, duration_seconds
)
SELECT
  'sess-pat-a-1', pat_a, 'elbow_flexion_extension_rep',
  '2026-12-01T09:00:00Z'::timestamptz, '2026-12-01T09:05:00Z'::timestamptz,
  10, 10, 0, NULL::integer, 88, 2, 3, true, '2026-12-01T08:58:00Z'::timestamptz, 'completed', 300
FROM _test_ids
UNION ALL
SELECT
  'sess-pat-b-1', pat_b, 'elbow_flexion_extension_rep',
  '2026-12-01T10:00:00Z'::timestamptz, '2026-12-01T10:05:00Z'::timestamptz,
  6, 10, 0, NULL::integer, 74, 4, 7, true, '2026-12-01T09:58:00Z'::timestamptz, 'safety_stop_pain', 300
FROM _test_ids;

-- Helper block to impersonate Supabase authenticated claims cleanly
CREATE OR REPLACE FUNCTION pg_temp.act_as_authenticated(uid uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE 'RESET ROLE';
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
END;
$$;

-- Scenario 1: Patient C attempts to self-create a doctor profile -> MUST FAIL RLS
SELECT pg_temp.act_as_authenticated('55555555-5555-4555-8555-555555555555'::uuid);
SELECT throws_ok(
  $$ INSERT INTO public.profiles (id, role, display_name) VALUES ('55555555-5555-4555-8555-555555555555', 'doctor', 'Fake Doctor') $$,
  '42501',
  NULL,
  'Scenario 1: Patient cannot self-insert profile with role = doctor'
);

-- Scenario 2: Patient C attempts to set their own assigned_doctor_id at signup -> MUST FAIL RLS
SELECT throws_ok(
  $$ INSERT INTO public.profiles (id, role, display_name, assigned_doctor_id) VALUES ('55555555-5555-4555-8555-555555555555', 'patient', 'Self Assigned', '11111111-1111-4111-8111-111111111111') $$,
  '42501',
  NULL,
  'Scenario 2: Patient cannot self-set assigned_doctor_id during signup'
);

-- Scenario 2b: Legitimate self-signup as patient with NULL assigned_doctor_id succeeds, then role mutation is blocked
SELECT lives_ok(
  $$ INSERT INTO public.profiles (id, display_name) VALUES ('55555555-5555-4555-8555-555555555555', 'Legit Patient C') $$,
  'Scenario 2b: Normal signup creates safe patient profile with default role'
);

-- Scenario 2c: Patient C attempts to escalate existing profile to role = doctor -> MUST FAIL
SELECT throws_ok(
  $$ UPDATE public.profiles SET role = 'doctor' WHERE id = '55555555-5555-4555-8555-555555555555' $$,
  '42501',
  NULL,
  'Scenario 2c: Patient cannot escalate profile role via UPDATE'
);

SELECT pg_temp.act_as_authenticated('33333333-3333-4333-8333-333333333333'::uuid); -- Patient A

-- Scenario 3: Patient A attempts to read Patient B's records -> 0 rows visible
SELECT is(
  (SELECT count(*)::int FROM public.session_records WHERE patient_id = '44444444-4444-4444-8444-444444444444'::uuid),
  0,
  'Scenario 3: Patient A cannot read Patient B session records'
);

-- Scenario 4: Patient A attempts to modify Patient B's plan -> 0 rows updated / RLS error
SELECT throws_ok(
  $$ INSERT INTO public.patient_plans (patient_id, doctor_id, pain_stop_threshold, assigned_exercises) VALUES ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', 9, '[]'::jsonb) $$,
  '42501',
  NULL,
  'Scenario 4a: Patient A cannot insert plan targeting Patient B'
);

WITH upd AS (
  UPDATE public.patient_plans SET pain_stop_threshold = 9 WHERE patient_id = '44444444-4444-4444-8444-444444444444'::uuid RETURNING id
)
SELECT is((SELECT count(*)::int FROM upd), 0, 'Scenario 4b: Patient A cannot update Patient B plan');

-- Scenario 5 & 6 & 7 & 8: Doctor A attacks unassigned Patient B / Doctor B's plan
SELECT pg_temp.act_as_authenticated('11111111-1111-4111-8111-111111111111'::uuid); -- Doctor A

-- Scenario 5: Doctor A attempts to create a plan for unassigned Patient C -> MUST FAIL RLS
SELECT throws_ok(
  $$ INSERT INTO public.patient_plans (patient_id, doctor_id, pain_stop_threshold, assigned_exercises) VALUES ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', 7, '[]'::jsonb) $$,
  '42501',
  NULL,
  'Scenario 5: Doctor A cannot create plan for unassigned Patient C'
);

-- Scenario 6: Doctor A attempts to read unassigned Patient B's session records -> 0 rows
SELECT is(
  (SELECT count(*)::int FROM public.session_records WHERE patient_id = '44444444-4444-4444-8444-444444444444'::uuid),
  0,
  'Scenario 6: Doctor A cannot read unassigned Patient B session records'
);

-- Doctor A CAN read assigned Patient A's session records
SELECT is(
  (SELECT count(*)::int FROM public.session_records WHERE patient_id = '33333333-3333-4333-8333-333333333333'::uuid),
  1,
  'Positive control: Doctor A can read assigned Patient A session records'
);

-- Scenario 7: Doctor A attempts to modify Doctor B's plan -> 0 rows updated
WITH upd AS (
  UPDATE public.patient_plans SET pain_stop_threshold = 2 WHERE patient_id = '44444444-4444-4444-8444-444444444444'::uuid RETURNING id
)
SELECT is((SELECT count(*)::int FROM upd), 0, 'Scenario 7: Doctor A cannot modify Doctor B plan');

-- Scenario 8: Doctor A attempts to reassign Patient A's existing plan to unauthorized Patient B -> MUST FAIL
SELECT throws_ok(
  $$ UPDATE public.patient_plans SET patient_id = '44444444-4444-4444-8444-444444444444' WHERE id = 'aaaa0000-0000-4000-8000-000000000001' $$,
  '42501',
  NULL,
  'Scenario 8: Doctor A cannot reassign existing plan to unrelated patient'
);

-- Scenarios 9 & 10: Unauthenticated anon access
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.patient_plans $$,
  '42501',
  NULL,
  'Scenario 9: Anonymous role cannot query patient_plans'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.session_records $$,
  '42501',
  NULL,
  'Scenario 10: Anonymous role cannot query session_records'
);

-- Explicit verification that private SECURITY DEFINER helpers reject anon execution
SELECT throws_ok(
  $$ SELECT private.is_authenticated_doctor() $$,
  '42501',
  NULL,
  'Security helper: anon cannot execute private.is_authenticated_doctor()'
);

SELECT * FROM finish();

ROLLBACK;
