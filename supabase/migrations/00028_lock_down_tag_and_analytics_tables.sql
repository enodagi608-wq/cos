ALTER TABLE public.analytics_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_patient_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialties ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.analytics_daily,
  public.patient_tags,
  public.patient_patient_tags,
  public.specialties
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.specialties TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_tags TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.patient_patient_tags TO authenticated;

DROP POLICY IF EXISTS specialties_public_read ON public.specialties;

CREATE POLICY specialties_public_read
  ON public.specialties
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY patient_tags_clinic_access
  ON public.patient_tags
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role,
        'super_admin'::public.user_role
      ]
    )
  );

CREATE POLICY patient_tags_clinic_manage
  ON public.patient_tags
  FOR ALL TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
    )
  );

CREATE POLICY patient_patient_tags_clinic_access
  ON public.patient_patient_tags
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.patients p
      JOIN public.patient_tags t
        ON t.id = patient_patient_tags.tag_id
       AND t.clinic_id = p.clinic_id
      WHERE p.id = patient_patient_tags.patient_id
        AND p.clinic_id = public.get_current_clinic_id()
        AND private.user_has_any_role(
          p.clinic_id,
          ARRAY[
            'owner'::public.user_role,
            'manager'::public.user_role,
            'doctor'::public.user_role,
            'nurse'::public.user_role,
            'super_admin'::public.user_role
          ]
        )
    )
  );

CREATE POLICY patient_patient_tags_clinic_update
  ON public.patient_patient_tags
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.patients p
      JOIN public.patient_tags t
        ON t.id = patient_patient_tags.tag_id
       AND t.clinic_id = p.clinic_id
      WHERE p.id = patient_patient_tags.patient_id
        AND p.clinic_id = public.get_current_clinic_id()
        AND private.user_has_any_role(
          p.clinic_id,
          ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.patients p
      JOIN public.patient_tags t
        ON t.id = patient_patient_tags.tag_id
       AND t.clinic_id = p.clinic_id
      WHERE p.id = patient_patient_tags.patient_id
        AND p.clinic_id = public.get_current_clinic_id()
        AND private.user_has_any_role(
          p.clinic_id,
          ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'super_admin'::public.user_role]
        )
    )
  );