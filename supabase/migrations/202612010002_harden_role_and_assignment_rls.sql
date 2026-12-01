-- RehabBuddy Security Hardening Migration
-- Addresses Audit Finding P0:
--   1. Blocks client role self-escalation ('doctor') and arbitrary assigned_doctor_id self-assignment on profiles.
--   2. Enforces explicit administrative doctor-patient assignment on patient_plans (SELECT/INSERT/UPDATE/DELETE)
--      and on session_records (SELECT), eliminating BOLA via fabricated patient_plans rows.
--   3. Uses minimal, locked-down SECURITY DEFINER helpers in a non-exposed private schema.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Safe column default so omitted role always defaults to least privilege
ALTER TABLE public.profiles
  ALTER COLUMN role SET DEFAULT 'patient';

-- Helper 1: Verifies caller (derived strictly from auth.uid()) holds a trusted doctor profile
CREATE OR REPLACE FUNCTION private.is_authenticated_doctor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles d
    WHERE d.id = (select auth.uid())
      AND d.role = 'doctor'
  );
$$;

-- Helper 2: Verifies caller is a doctor AND the target patient is administratively assigned to them
CREATE OR REPLACE FUNCTION private.is_assigned_doctor_for_patient(target_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles pt
    INNER JOIN public.profiles doc ON doc.id = pt.assigned_doctor_id
    WHERE pt.id = target_patient_id
      AND pt.role = 'patient'
      AND pt.assigned_doctor_id = (select auth.uid())
      AND doc.id = (select auth.uid())
      AND doc.role = 'doctor'
  );
$$;

-- Lock down execution permissions strictly to authenticated sessions (never PUBLIC or anon)
REVOKE ALL ON FUNCTION private.is_authenticated_doctor() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_assigned_doctor_for_patient(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_authenticated_doctor() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_assigned_doctor_for_patient(uuid) TO authenticated;

-- Defense-in-depth trigger preventing client sessions from mutating protected profile fields
-- or changing the patient/doctor ownership of an existing plan.
CREATE OR REPLACE FUNCTION private.enforce_profile_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized modification of profile role' USING ERRCODE = '42501';
    END IF;
    IF NEW.assigned_doctor_id IS DISTINCT FROM OLD.assigned_doctor_id THEN
      RAISE EXCEPTION 'Unauthorized modification of assigned_doctor_id' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.enforce_patient_plan_ownership_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.patient_id IS DISTINCT FROM OLD.patient_id THEN
      RAISE EXCEPTION 'Cannot reassign existing plan to a different patient_id' USING ERRCODE = '42501';
    END IF;
    IF NEW.doctor_id IS DISTINCT FROM OLD.doctor_id THEN
      RAISE EXCEPTION 'Cannot reassign existing plan to a different doctor_id' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_profile_immutability() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.enforce_patient_plan_ownership_immutability() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.enforce_profile_immutability() TO authenticated;
GRANT EXECUTE ON FUNCTION private.enforce_patient_plan_ownership_immutability() TO authenticated;

DROP TRIGGER IF EXISTS trg_profiles_immutable_security_cols ON public.profiles;
CREATE TRIGGER trg_profiles_immutable_security_cols
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_profile_immutability();

DROP TRIGGER IF EXISTS trg_patient_plans_immutable_owner_cols ON public.patient_plans;
CREATE TRIGGER trg_patient_plans_immutable_owner_cols
  BEFORE UPDATE ON public.patient_plans
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_patient_plan_ownership_immutability();

-- Maintain restrictive privilege matrix
REVOKE ALL ON TABLE public.profiles, public.patient_plans, public.session_records FROM PUBLIC, anon;
REVOKE DELETE ON TABLE public.profiles, public.session_records FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (display_name) ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.session_records TO authenticated;

-- 1. Hardened Profiles Policies
DROP POLICY IF EXISTS "profiles_select_self_or_assigned_doctor" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_self_patient" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;

CREATE POLICY "profiles_select_self_or_assigned_doctor"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR (
      (select auth.uid()) = assigned_doctor_id
      AND (select private.is_authenticated_doctor())
    )
  );

-- Normal client signup may ONLY create its own patient profile with no pre-assigned doctor
CREATE POLICY "profiles_insert_self_patient"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = id
    AND role = 'patient'
    AND assigned_doctor_id IS NULL
  );

-- Clients may update only their own display_name (GRANT UPDATE (display_name) + trigger lock role/assigned_doctor_id)
CREATE POLICY "profiles_update_self"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK (
    (select auth.uid()) = id
    AND role IN ('patient', 'doctor')
  );

-- 2. Hardened Patient Plans Policies (explicitly tied to profiles.assigned_doctor_id)
DROP POLICY IF EXISTS "patient_plans_select_owner_or_doctor" ON public.patient_plans;
DROP POLICY IF EXISTS "patient_plans_doctor_insert" ON public.patient_plans;
DROP POLICY IF EXISTS "patient_plans_doctor_update" ON public.patient_plans;
DROP POLICY IF EXISTS "patient_plans_doctor_delete" ON public.patient_plans;

CREATE POLICY "patient_plans_select_owner_or_doctor"
  ON public.patient_plans
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = patient_id
    OR (
      (select auth.uid()) = doctor_id
      AND (select private.is_assigned_doctor_for_patient(patient_id))
    )
  );

CREATE POLICY "patient_plans_doctor_insert"
  ON public.patient_plans
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = doctor_id
    AND (select private.is_assigned_doctor_for_patient(patient_id))
  );

CREATE POLICY "patient_plans_doctor_update"
  ON public.patient_plans
  FOR UPDATE
  TO authenticated
  USING (
    (select auth.uid()) = doctor_id
    AND (select private.is_assigned_doctor_for_patient(patient_id))
  )
  WITH CHECK (
    (select auth.uid()) = doctor_id
    AND (select private.is_assigned_doctor_for_patient(patient_id))
  );

CREATE POLICY "patient_plans_doctor_delete"
  ON public.patient_plans
  FOR DELETE
  TO authenticated
  USING (
    (select auth.uid()) = doctor_id
    AND (select private.is_assigned_doctor_for_patient(patient_id))
  );

-- 3. Hardened Session Records Policies (never trust patient_plans links alone; require assigned doctor)
DROP POLICY IF EXISTS "session_records_select_patient_or_assigned_doctor" ON public.session_records;
DROP POLICY IF EXISTS "session_records_insert_consented_patient" ON public.session_records;
DROP POLICY IF EXISTS "session_records_update_consented_patient" ON public.session_records;

CREATE POLICY "session_records_select_patient_or_assigned_doctor"
  ON public.session_records
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = patient_id
    OR (select private.is_assigned_doctor_for_patient(patient_id))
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
