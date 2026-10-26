-- COS Database: close RLS gaps identified during local catalog verification.
-- This is forward-only so the historical migration sequence remains preserved.

ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_reschedule_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.service_categories,
  public.doctor_services,
  public.appointment_status_history,
  public.appointment_reschedule_history
FROM anon, authenticated;

CREATE POLICY service_categories_clinic_access
  ON public.service_categories
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY service_categories_clinic_manage
  ON public.service_categories
  FOR ALL TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY doctor_services_clinic_access
  ON public.doctor_services
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.doctors d
      JOIN public.services s ON s.id = doctor_services.service_id
      WHERE d.id = doctor_services.doctor_id
        AND d.clinic_id = public.get_current_clinic_id()
        AND s.clinic_id = d.clinic_id
    )
  );

CREATE POLICY doctor_services_clinic_manage
  ON public.doctor_services
  FOR ALL TO authenticated
  USING (
    private.user_has_any_role(
      public.get_current_clinic_id(),
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
    AND EXISTS (
      SELECT 1
      FROM public.doctors d
      JOIN public.services s ON s.id = doctor_services.service_id
      WHERE d.id = doctor_services.doctor_id
        AND d.clinic_id = public.get_current_clinic_id()
        AND s.clinic_id = d.clinic_id
    )
  )
  WITH CHECK (
    private.user_has_any_role(
      public.get_current_clinic_id(),
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
    AND EXISTS (
      SELECT 1
      FROM public.doctors d
      JOIN public.services s ON s.id = doctor_services.service_id
      WHERE d.id = doctor_services.doctor_id
        AND d.clinic_id = public.get_current_clinic_id()
        AND s.clinic_id = d.clinic_id
    )
  );

CREATE POLICY appointment_status_history_clinic_access
  ON public.appointment_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.id = appointment_status_history.appointment_id
        AND a.clinic_id = public.get_current_clinic_id()
    )
  );

CREATE POLICY appointment_status_history_append
  ON public.appointment_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.id = appointment_status_history.appointment_id
        AND a.clinic_id = public.get_current_clinic_id()
    )
    AND private.user_has_any_role(
      public.get_current_clinic_id(),
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY appointment_reschedule_history_clinic_access
  ON public.appointment_reschedule_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.id = appointment_reschedule_history.appointment_id
        AND a.clinic_id = public.get_current_clinic_id()
    )
  );

CREATE POLICY appointment_reschedule_history_append
  ON public.appointment_reschedule_history
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.appointments a
      WHERE a.id = appointment_reschedule_history.appointment_id
        AND a.clinic_id = public.get_current_clinic_id()
    )
    AND private.user_has_any_role(
      public.get_current_clinic_id(),
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'receptionist'::public.user_role,
        'doctor'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );
