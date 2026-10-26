-- Make appointment history an atomic database record of persisted changes.

ALTER TABLE public.appointment_status_history
  ADD COLUMN IF NOT EXISTS changed_by_patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL;
ALTER TABLE public.appointment_reschedule_history
  ADD COLUMN IF NOT EXISTS changed_by_patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION private.guard_appointment_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_actor_id UUID;
  v_service_role BOOLEAN;
  v_clinic_staff BOOLEAN;
  v_current_doctor BOOLEAN;
  v_patient_owner BOOLEAN;
  v_schedule_changed BOOLEAN;
  v_transition_allowed BOOLEAN;
BEGIN
  v_actor_id := private.get_current_user_id();
  v_service_role := auth.role() IS NOT DISTINCT FROM 'service_role';

  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('draft'::public.appointment_status, 'pending'::public.appointment_status) THEN
      RAISE EXCEPTION 'Appointments must be created in draft or pending status'
        USING ERRCODE = '23514';
    END IF;

    IF NOT private.appointment_references_match_clinic(
      NEW.patient_id, NEW.clinic_id, NEW.doctor_id, NEW.service_id
    ) THEN
      RAISE EXCEPTION 'Appointment references must belong to the same clinic'
        USING ERRCODE = '23514';
    END IF;

    IF NOT v_service_role AND (
      v_actor_id IS NULL
      OR NOT private.user_has_any_role(
        NEW.clinic_id,
        ARRAY[
          'owner'::public.user_role,
          'manager'::public.user_role,
          'receptionist'::public.user_role,
          'super_admin'::public.user_role
        ]
      )
    ) THEN
      RAISE EXCEPTION 'An authorized clinic staff member must create the appointment'
        USING ERRCODE = '42501';
    END IF;

    NEW.created_by := CASE WHEN v_service_role THEN NULL ELSE v_actor_id END;
    NEW.cancelled_by := NULL;
    NEW.cancelled_at := NULL;
    RETURN NEW;
  END IF;

  v_clinic_staff := private.user_has_any_role(
    OLD.clinic_id,
    ARRAY[
      'owner'::public.user_role,
      'manager'::public.user_role,
      'receptionist'::public.user_role,
      'super_admin'::public.user_role
    ]
  );
  v_current_doctor := private.is_current_doctor(OLD.doctor_id, OLD.clinic_id);
  v_patient_owner := private.patient_appointment_matches_clinic(
    OLD.patient_id, OLD.clinic_id, OLD.doctor_id, OLD.service_id
  );
  v_schedule_changed := OLD.start_time IS DISTINCT FROM NEW.start_time
    OR OLD.end_time IS DISTINCT FROM NEW.end_time;

  IF v_schedule_changed AND OLD.status NOT IN (
    'draft'::public.appointment_status,
    'pending'::public.appointment_status,
    'confirmed'::public.appointment_status,
    'rescheduled'::public.appointment_status
  ) AND NOT v_service_role THEN
    RAISE EXCEPTION 'Appointments in this state cannot be rescheduled'
      USING ERRCODE = '23514';
  END IF;

  IF v_patient_owner AND NOT v_service_role AND NOT v_clinic_staff AND NOT v_current_doctor
    AND (
      NEW.clinic_id IS DISTINCT FROM OLD.clinic_id
      OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
      OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
      OR NEW.service_id IS DISTINCT FROM OLD.service_id
      OR (v_schedule_changed AND OLD.status NOT IN ('pending', 'confirmed'))
    )
  THEN
    RAISE EXCEPTION 'Patients cannot reassign appointment ownership or references'
      USING ERRCODE = '42501';
  END IF;

  IF v_patient_owner AND NOT v_service_role AND NOT v_clinic_staff AND NOT v_current_doctor
    AND (to_jsonb(NEW) - ARRAY[
      'status', 'start_time', 'end_time', 'cancellation_reason', 'cancelled_at',
      'cancelled_by', 'updated_at'
    ]) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY[
      'status', 'start_time', 'end_time', 'cancellation_reason', 'cancelled_at',
      'cancelled_by', 'updated_at'
    ])
  THEN
    RAISE EXCEPTION 'Patients may only cancel or reschedule their own appointment'
      USING ERRCODE = '42501';
  END IF;

  IF (NOT v_service_role) AND (v_current_doctor OR private.user_has_role(
    OLD.clinic_id, 'receptionist'::public.user_role
  )) AND (
    NEW.clinic_id IS DISTINCT FROM OLD.clinic_id
    OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
    OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
    OR NEW.service_id IS DISTINCT FROM OLD.service_id
  ) THEN
    RAISE EXCEPTION 'Doctors and receptionists cannot reassign appointment references'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.appointment_references_match_clinic(
    NEW.patient_id, NEW.clinic_id, NEW.doctor_id, NEW.service_id
  ) THEN
    RAISE EXCEPTION 'Appointment references must belong to the same clinic'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_transition_allowed := CASE OLD.status
      WHEN 'draft' THEN NEW.status IN ('pending', 'cancelled')
      WHEN 'pending' THEN NEW.status IN ('confirmed', 'cancelled', 'no_show')
      WHEN 'confirmed' THEN NEW.status IN ('checked_in', 'cancelled', 'rescheduled', 'no_show')
      WHEN 'checked_in' THEN NEW.status IN ('waiting', 'cancelled', 'no_show')
      WHEN 'waiting' THEN NEW.status IN ('in_progress', 'cancelled', 'no_show')
      WHEN 'in_progress' THEN NEW.status IN ('completed', 'cancelled')
      WHEN 'rescheduled' THEN NEW.status IN ('pending', 'confirmed', 'cancelled')
      ELSE FALSE
    END;

    IF NOT v_transition_allowed THEN
      RAISE EXCEPTION 'Invalid appointment transition: % -> %', OLD.status, NEW.status
        USING ERRCODE = '23514';
    END IF;

    IF NOT v_service_role AND NOT (
      private.user_has_any_role(
        OLD.clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
      )
      OR (
        private.user_has_role(OLD.clinic_id, 'receptionist'::public.user_role)
        AND OLD.status IN ('pending', 'confirmed', 'checked_in', 'waiting', 'in_progress')
        AND NEW.status IN ('confirmed', 'checked_in', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show')
      )
      OR (
        v_current_doctor
        AND OLD.status IN ('confirmed', 'checked_in', 'waiting', 'in_progress')
        AND NEW.status IN ('checked_in', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show')
      )
      OR (v_patient_owner AND OLD.status IN ('pending', 'confirmed') AND NEW.status = 'cancelled')
    ) THEN
      RAISE EXCEPTION 'The current actor is not authorized for this appointment transition'
        USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.appointment_status_history (
      appointment_id, from_status, to_status, changed_by, changed_by_patient_id, reason, created_at
    )
    VALUES (
      OLD.id, OLD.status, NEW.status,
      CASE WHEN v_patient_owner THEN NULL ELSE v_actor_id END,
      CASE WHEN v_patient_owner THEN OLD.patient_id END,
      CASE WHEN NEW.status = 'cancelled' THEN NEW.cancellation_reason END,
      pg_catalog.clock_timestamp()
    );

    IF NEW.status = 'cancelled' THEN
      NEW.cancelled_by := v_actor_id;
      NEW.cancelled_at := pg_catalog.clock_timestamp();
    END IF;
  END IF;

  IF v_schedule_changed THEN
    IF NOT v_service_role AND NOT v_clinic_staff AND NOT v_current_doctor AND NOT v_patient_owner THEN
      RAISE EXCEPTION 'The current actor is not authorized to reschedule this appointment'
        USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.appointment_reschedule_history (
      appointment_id, old_start_time, new_start_time, reason, changed_by, changed_by_patient_id, created_at
    )
    VALUES (
      OLD.id, OLD.start_time, NEW.start_time, 'Appointment rescheduled',
      CASE WHEN v_patient_owner THEN NULL ELSE v_actor_id END,
      CASE WHEN v_patient_owner THEN OLD.patient_id END,
      pg_catalog.clock_timestamp()
    );
  END IF;

  NEW.created_by := OLD.created_by;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at AND NEW.deleted_at IS NOT NULL THEN
    NEW.deleted_by := v_actor_id;
  ELSE
    NEW.deleted_by := OLD.deleted_by;
  END IF;

  IF NEW.status IS NOT DISTINCT FROM 'cancelled'::public.appointment_status
    AND OLD.status IS DISTINCT FROM NEW.status
  THEN
    NULL;
  ELSE
    NEW.cancelled_by := OLD.cancelled_by;
    NEW.cancelled_at := OLD.cancelled_at;
    NEW.cancellation_reason := OLD.cancellation_reason;
  END IF;

  NEW.updated_at := pg_catalog.clock_timestamp();

  RETURN NEW;
END;
$function$;

ALTER FUNCTION private.guard_appointment_history() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.guard_appointment_history()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS appointments_guard_and_record_history ON public.appointments;
CREATE TRIGGER appointments_guard_and_record_history
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.guard_appointment_history();

CREATE OR REPLACE FUNCTION private.record_appointment_creation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
BEGIN
  INSERT INTO public.appointment_status_history (
    appointment_id, from_status, to_status, changed_by, changed_by_patient_id, reason, created_at
  )
  VALUES (
    NEW.id, NULL, NEW.status, private.get_current_user_id(), NULL,
    CASE WHEN NEW.source = 'online_booking' THEN 'Public online booking' END,
    pg_catalog.clock_timestamp()
  );
  RETURN NEW;
END;
$function$;

ALTER FUNCTION private.record_appointment_creation() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.record_appointment_creation()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS appointments_record_creation_history ON public.appointments;
CREATE TRIGGER appointments_record_creation_history
  AFTER INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.record_appointment_creation();

DROP POLICY IF EXISTS appointment_status_history_append ON public.appointment_status_history;
DROP POLICY IF EXISTS appointment_reschedule_history_append ON public.appointment_reschedule_history;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.appointment_status_history,
  public.appointment_reschedule_history
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE
  public.appointment_status_history,
  public.appointment_reschedule_history
  TO authenticated;