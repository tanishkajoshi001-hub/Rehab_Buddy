-- RehabBuddy Initial Postgres Schema & Row-Level Security
-- Reference: RehabBuddy Architecture, Person 2 Final Stage, & Person 4 Data Contracts.
-- Privacy Guarantee: Stores strictly derived mathematical session telemetry & clinician plans.
-- Raw camera frames, video blobs, and images are NEVER stored or transmitted.

-- 1. User profiles (patients & clinicians)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('patient', 'doctor')),
  display_name text NOT NULL,
  assigned_doctor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Clinician-assigned exercise plans (one active plan per patient)
CREATE TABLE IF NOT EXISTS public.patient_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pain_stop_threshold integer NOT NULL CHECK (pain_stop_threshold BETWEEN 0 AND 10),
  assigned_exercises jsonb NOT NULL DEFAULT '[]'::jsonb,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patient_plans_one_active_per_patient UNIQUE (patient_id)
);

-- 3. Consented derived session metrics (zero raw video/frame data)
CREATE TABLE IF NOT EXISTS public.session_records (
  id text PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.patient_plans(id) ON DELETE SET NULL,
  exercise_id text NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  reps_completed integer NOT NULL CHECK (reps_completed >= 0),
  rep_goal integer CHECK (rep_goal IS NULL OR rep_goal > 0),
  hold_completed_ms integer NOT NULL CHECK (hold_completed_ms >= 0),
  hold_goal_ms integer CHECK (hold_goal_ms IS NULL OR hold_goal_ms > 0),
  accuracy_percent numeric CHECK (accuracy_percent IS NULL OR (accuracy_percent >= 0 AND accuracy_percent <= 100)),
  pain_before integer NOT NULL CHECK (pain_before BETWEEN 0 AND 10),
  pain_after integer NOT NULL CHECK (pain_after BETWEEN 0 AND 10),
  derived_data_consent_granted boolean NOT NULL DEFAULT false,
  derived_data_consent_at timestamptz,
  stop_reason text NOT NULL,
  duration_seconds numeric NOT NULL CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_records_consent_required CHECK (derived_data_consent_granted = true),
  CONSTRAINT session_records_time_order CHECK (ended_at >= started_at)
);

-- Performance indexes for foreign keys and roster/progress queries
CREATE INDEX IF NOT EXISTS idx_profiles_assigned_doctor
  ON public.profiles(assigned_doctor_id)
  WHERE assigned_doctor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_patient_plans_doctor
  ON public.patient_plans(doctor_id);

CREATE INDEX IF NOT EXISTS idx_session_records_patient_started
  ON public.session_records(patient_id, started_at DESC);

-- Expose public tables to authenticated API role only (anon has no direct patient/doctor access)
-- Restrict authenticated profile updates strictly to display_name so users cannot self-escalate role or assigned_doctor_id.
REVOKE ALL ON TABLE public.profiles, public.patient_plans, public.session_records FROM anon;
GRANT SELECT, INSERT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (display_name) ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.patient_plans, public.session_records TO authenticated;

-- Enable Row-Level Security on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_records ENABLE ROW LEVEL SECURITY;

-- Profiles RLS (non-recursive ownership & doctor roster read)
CREATE POLICY "profiles_select_self_or_assigned_doctor"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR (select auth.uid()) = assigned_doctor_id
  );

CREATE POLICY "profiles_insert_self"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles_update_self"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- Patient Plans RLS
CREATE POLICY "patient_plans_select_owner_or_doctor"
  ON public.patient_plans
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = patient_id
    OR (select auth.uid()) = doctor_id
  );

CREATE POLICY "patient_plans_doctor_insert"
  ON public.patient_plans
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles d
      WHERE d.id = (select auth.uid()) AND d.role = 'doctor'
    )
  );

CREATE POLICY "patient_plans_doctor_update"
  ON public.patient_plans
  FOR UPDATE
  TO authenticated
  USING (
    (select auth.uid()) = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles d
      WHERE d.id = (select auth.uid()) AND d.role = 'doctor'
    )
  )
  WITH CHECK (
    (select auth.uid()) = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles d
      WHERE d.id = (select auth.uid()) AND d.role = 'doctor'
    )
  );

-- Session Records RLS (patients write consented rows; assigned doctors read progress/pain reports)
CREATE POLICY "session_records_select_patient_or_assigned_doctor"
  ON public.session_records
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = patient_id
    OR EXISTS (
      SELECT 1 FROM public.patient_plans p
      WHERE p.patient_id = session_records.patient_id
        AND p.doctor_id = (select auth.uid())
    )
  );

CREATE POLICY "session_records_insert_consented_patient"
  ON public.session_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = patient_id
    AND derived_data_consent_granted = true
  );

CREATE POLICY "session_records_update_consented_patient"
  ON public.session_records
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = patient_id)
  WITH CHECK (
    (select auth.uid()) = patient_id
    AND derived_data_consent_granted = true
  );
