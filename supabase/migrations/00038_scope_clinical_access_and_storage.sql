-- Tighten clinician scope and establish the Storage boundary for uploaded files.
-- Additive/non-destructive: no existing business rows or objects are deleted.

BEGIN;

CREATE OR REPLACE FUNCTION private.doctor_can_access_patient(
  p_patient_id UUID,
  p_clinic_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET row_security = off
AS $function$
  SELECT p_patient_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.appointments AS appointment
    WHERE appointment.patient_id = p_patient_id
      AND appointment.clinic_id = p_clinic_id
      AND appointment.deleted_at IS NULL
      AND private.is_current_doctor(appointment.doctor_id, p_clinic_id)
  );
$function$;
ALTER FUNCTION private.doctor_can_access_patient(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.doctor_can_access_patient(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.doctor_can_access_patient(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION private.attachment_patient_id(
  p_clinic_id UUID,
  p_patient_id UUID,
  p_medical_record_id UUID
)
RETURNS UUID
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_record_patient_id UUID;
BEGIN
  IF p_medical_record_id IS NOT NULL THEN
    SELECT record.patient_id INTO v_record_patient_id
    FROM public.medical_records AS record
    WHERE record.id = p_medical_record_id AND record.clinic_id = p_clinic_id;
    IF v_record_patient_id IS NULL OR (p_patient_id IS NOT NULL AND p_patient_id <> v_record_patient_id) THEN
      RETURN NULL;
    END IF;
    RETURN v_record_patient_id;
  END IF;
  IF p_patient_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.patients AS patient
    WHERE patient.id = p_patient_id AND patient.clinic_id = p_clinic_id
  ) THEN
    RETURN p_patient_id;
  END IF;
  RETURN NULL;
END;
$function$;
ALTER FUNCTION private.attachment_patient_id(UUID, UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.attachment_patient_id(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.attachment_patient_id(UUID, UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS patients_clinic_select ON public.patients;
CREATE POLICY patients_clinic_select ON public.patients
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(id, clinic_id)
      )
    )
  );

DROP POLICY IF EXISTS patient_profiles_sensitive_access ON public.patient_profiles;
CREATE POLICY patient_profiles_sensitive_access ON public.patient_profiles
  FOR SELECT TO authenticated
  USING (
    patient_id IN (
      SELECT patient.id FROM public.patients AS patient
      WHERE patient.clinic_id = public.get_current_clinic_id()
    )
    AND (
      private.user_has_any_role(
        public.get_current_clinic_id(),
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
      )
      OR private.doctor_can_access_patient(patient_id, public.get_current_clinic_id())
    )
  );

DROP POLICY IF EXISTS attachments_select ON public.attachments;
CREATE POLICY attachments_select ON public.attachments
  FOR SELECT TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(
          private.attachment_patient_id(clinic_id, patient_id, medical_record_id), clinic_id
        )
      )
    )
  );

DROP POLICY IF EXISTS attachments_insert ON public.attachments;
CREATE POLICY attachments_insert ON public.attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.attachment_patient_id(clinic_id, patient_id, medical_record_id) IS NOT NULL
    AND (
      private.user_has_any_role(
        clinic_id,
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
      )
      OR (
        private.user_has_role(clinic_id, 'doctor'::public.user_role)
        AND private.doctor_can_access_patient(
          private.attachment_patient_id(clinic_id, patient_id, medical_record_id), clinic_id
        )
      )
    )
  );

DROP POLICY IF EXISTS attachments_update ON public.attachments;
CREATE POLICY attachments_update ON public.attachments
  FOR UPDATE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
    )
  )
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.attachment_patient_id(clinic_id, patient_id, medical_record_id) IS NOT NULL
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
    )
  );

DROP POLICY IF EXISTS attachments_delete ON public.attachments;
CREATE POLICY attachments_delete ON public.attachments
  FOR DELETE TO authenticated
  USING (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  );

CREATE OR REPLACE FUNCTION private.storage_path_uuid(p_value TEXT)
RETURNS UUID
LANGUAGE plpgsql IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
BEGIN
  IF p_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN p_value::UUID;
  END IF;
  RETURN NULL;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$function$;
ALTER FUNCTION private.storage_path_uuid(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.storage_path_uuid(TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.storage_path_uuid(TEXT) TO authenticated;

-- Clinical documents are private; clinic identity and patient identity are
-- encoded in the object path as clinic-id/{documents|consents}/patient-id/uuid.ext.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('clinic-logos', 'clinic-logos', TRUE, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif']),
  ('doctor-photos', 'doctor-photos', TRUE, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif']),
  ('patient-documents', 'patient-documents', FALSE, 10485760, ARRAY[
    'application/pdf','image/jpeg','image/png','image/webp',
    'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ])
ON CONFLICT (id) DO NOTHING;

UPDATE storage.buckets
SET public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
      'application/pdf','image/jpeg','image/png','image/webp',
      'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
WHERE id = 'patient-documents';

DROP POLICY IF EXISTS cos_patient_documents_insert ON storage.objects;
CREATE POLICY cos_patient_documents_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'patient-documents'
    AND split_part(objects.name, '/', 2) IN ('documents', 'consents')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.storage_path_uuid(split_part(objects.name, '/', 3)) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.patients AS patient
      WHERE patient.id = private.storage_path_uuid(split_part(objects.name, '/', 3))
        AND patient.clinic_id = private.storage_path_uuid(split_part(objects.name, '/', 1))
    )
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'doctor'::public.user_role, 'nurse'::public.user_role]
    )
  );

DROP POLICY IF EXISTS cos_patient_documents_select ON storage.objects;
CREATE POLICY cos_patient_documents_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'patient-documents'
    AND split_part(objects.name, '/', 2) IN ('documents', 'consents')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.storage_path_uuid(split_part(objects.name, '/', 3)) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.patients AS patient
      WHERE patient.id = private.storage_path_uuid(split_part(objects.name, '/', 3))
        AND patient.clinic_id = private.storage_path_uuid(split_part(objects.name, '/', 1))
    )
    AND (
      private.user_has_any_role(
        private.storage_path_uuid(split_part(objects.name, '/', 1)),
        ARRAY['owner'::public.user_role, 'manager'::public.user_role, 'nurse'::public.user_role]
      )
      OR (
        private.user_has_role(
          private.storage_path_uuid(split_part(objects.name, '/', 1)), 'doctor'::public.user_role
        )
        AND private.doctor_can_access_patient(
          private.storage_path_uuid(split_part(objects.name, '/', 3)),
          private.storage_path_uuid(split_part(objects.name, '/', 1))
        )
      )
    )
  );

DROP POLICY IF EXISTS cos_patient_documents_delete ON storage.objects;
CREATE POLICY cos_patient_documents_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'patient-documents'
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  );

DROP POLICY IF EXISTS cos_clinic_images_insert ON storage.objects;
CREATE POLICY cos_clinic_images_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('clinic-logos', 'doctor-photos')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  );

DROP POLICY IF EXISTS cos_clinic_images_update ON storage.objects;
CREATE POLICY cos_clinic_images_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('clinic-logos', 'doctor-photos')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  )
  WITH CHECK (
    bucket_id IN ('clinic-logos', 'doctor-photos')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  );

DROP POLICY IF EXISTS cos_clinic_images_delete ON storage.objects;
CREATE POLICY cos_clinic_images_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('clinic-logos', 'doctor-photos')
    AND private.storage_path_uuid(split_part(objects.name, '/', 1)) IS NOT NULL
    AND private.user_has_any_role(
      private.storage_path_uuid(split_part(objects.name, '/', 1)),
      ARRAY['owner'::public.user_role, 'manager'::public.user_role]
    )
  );

COMMIT;
