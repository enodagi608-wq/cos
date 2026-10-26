-- COS Database: grant only the client operations covered by 00023 policies.

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.service_categories, public.doctor_services
  TO authenticated;

GRANT SELECT, INSERT
  ON TABLE public.appointment_status_history,
             public.appointment_reschedule_history
  TO authenticated;
