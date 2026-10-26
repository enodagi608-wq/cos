-- Give receptionists only the patient directory projection needed for booking.
-- The patients base table remains unreadable and directly unwritable to them.
BEGIN;

DROP POLICY IF EXISTS patients_clinic_insert ON public.patients;
CREATE POLICY patients_clinic_insert ON public.patients
  FOR INSERT TO authenticated
  WITH CHECK (
    clinic_id = public.get_current_clinic_id()
    AND private.user_has_any_role(
      clinic_id,
      ARRAY[
        'owner'::public.user_role,
        'manager'::public.user_role,
        'doctor'::public.user_role,
        'nurse'::public.user_role
      ]
    )
  );

DROP POLICY IF EXISTS patients_clinic_update ON public.patients;
CREATE POLICY patients_clinic_update ON public.patients
  FOR UPDATE TO authenticated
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
  )
  WITH CHECK (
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

CREATE OR REPLACE FUNCTION public.list_reception_patient_directory(
  p_clinic_id UUID,
  p_search TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'all',
  p_offset INTEGER DEFAULT 0,
  p_limit INTEGER DEFAULT 20,
  p_patient_ids UUID[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_data JSONB;
  v_total BIGINT;
  v_search TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(p_search)), '');
BEGIN
  IF NOT private.user_has_role(p_clinic_id, 'receptionist'::public.user_role) THEN
    RAISE EXCEPTION 'Reception directory authorization required' USING ERRCODE = '42501';
  END IF;
  IF p_search IS NOT NULL AND pg_catalog.length(p_search) > 200 THEN
    RAISE EXCEPTION 'Search term is too long' USING ERRCODE = '22023';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('all', 'active', 'inactive')
     OR p_offset IS NULL OR p_offset < 0 OR p_offset > 100000
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR (p_patient_ids IS NOT NULL AND pg_catalog.cardinality(p_patient_ids) > 100) THEN
    RAISE EXCEPTION 'Invalid reception directory page' USING ERRCODE = '22023';
  END IF;

  WITH filtered AS (
    SELECT patient.id, patient.clinic_id, patient.name, patient.phone,
           patient.email, patient.status, patient.created_at
    FROM public.patients AS patient
    WHERE patient.clinic_id = p_clinic_id
      AND patient.deleted_at IS NULL
      AND (p_patient_ids IS NULL OR patient.id = ANY(p_patient_ids))
      AND (p_status = 'all' OR patient.status = p_status)
      AND (
        v_search IS NULL OR pg_catalog.length(v_search) < 2
        OR pg_catalog.strpos(pg_catalog.lower(pg_catalog.concat_ws(' ', patient.name, patient.phone, patient.email)), v_search) > 0
      )
  ), page AS (
    SELECT filtered.*
    FROM filtered
    ORDER BY filtered.name, filtered.id
    OFFSET CASE WHEN p_patient_ids IS NULL THEN p_offset ELSE 0 END
    LIMIT p_limit
  )
  SELECT
    COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', page.id,
      'clinic_id', page.clinic_id,
      'name', page.name,
      'phone', page.phone,
      'email', page.email,
      'status', page.status,
      'created_at', page.created_at
    ) ORDER BY page.name, page.id), '[]'::JSONB),
    (SELECT pg_catalog.count(*) FROM filtered)
  INTO v_data, v_total
  FROM page;

  INSERT INTO public.data_access_logs (
    clinic_id, user_id, action, entity_type, entity_id, classification, reason
  )
  SELECT p_clinic_id, private.get_current_user_id(), 'READ', 'patient',
         (entry.value->>'id')::UUID, 'sensitive'::public.data_classification,
         'Reception patient directory'
  FROM pg_catalog.jsonb_array_elements(v_data) AS entry(value);

  RETURN pg_catalog.jsonb_build_object('data', v_data, 'total', v_total);
END;
$function$;
ALTER FUNCTION public.list_reception_patient_directory(UUID, TEXT, TEXT, INTEGER, INTEGER, UUID[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_reception_patient_directory(UUID, TEXT, TEXT, INTEGER, INTEGER, UUID[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_reception_patient_directory(UUID, TEXT, TEXT, INTEGER, INTEGER, UUID[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_reception_patient(
  p_clinic_id UUID,
  p_name TEXT,
  p_phone TEXT DEFAULT NULL,
  p_email TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_name TEXT := pg_catalog.btrim(p_name);
  v_first_name TEXT;
  v_last_name TEXT;
  v_patient public.patients%ROWTYPE;
BEGIN
  IF NOT private.user_has_role(p_clinic_id, 'receptionist'::public.user_role) THEN
    RAISE EXCEPTION 'Reception directory authorization required' USING ERRCODE = '42501';
  END IF;
  IF v_name IS NULL OR pg_catalog.length(v_name) NOT BETWEEN 1 AND 200
     OR (p_phone IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_phone)) > 50)
     OR (NULLIF(pg_catalog.btrim(p_email), '') IS NOT NULL AND (
       pg_catalog.length(pg_catalog.btrim(p_email)) > 320
       OR pg_catalog.btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     )) THEN
    RAISE EXCEPTION 'Invalid patient directory fields' USING ERRCODE = '22023';
  END IF;
  IF (NULLIF(pg_catalog.btrim(p_phone), '') IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.patients AS existing
        WHERE existing.clinic_id = p_clinic_id AND existing.deleted_at IS NULL
          AND existing.phone = NULLIF(pg_catalog.btrim(p_phone), '')
      )) OR (NULLIF(pg_catalog.btrim(p_email), '') IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.patients AS existing
        WHERE existing.clinic_id = p_clinic_id AND existing.deleted_at IS NULL
          AND pg_catalog.lower(existing.email) = pg_catalog.lower(NULLIF(pg_catalog.btrim(p_email), ''))
      )) THEN
    RAISE EXCEPTION 'Patient contact already exists' USING ERRCODE = '23505';
  END IF;

  v_first_name := pg_catalog.split_part(v_name, ' ', 1);
  v_last_name := COALESCE(NULLIF(pg_catalog.btrim(pg_catalog.substr(v_name, pg_catalog.length(v_first_name) + 1)), ''), '');
  INSERT INTO public.patients (
    clinic_id, first_name, last_name, name, phone, email,
    consent_for_contact, consent_for_treatment, consent_for_data_processing,
    communication_preferences
  ) VALUES (
    p_clinic_id, v_first_name, v_last_name, v_name,
    NULLIF(pg_catalog.btrim(p_phone), ''),
    NULLIF(pg_catalog.btrim(p_email), ''),
    FALSE, FALSE, FALSE,
    '{"email":false,"sms":false,"whatsapp":false}'::JSONB
  ) RETURNING * INTO v_patient;

  INSERT INTO public.data_access_logs (
    clinic_id, user_id, action, entity_type, entity_id, classification, reason
  ) VALUES (
    p_clinic_id, private.get_current_user_id(), 'CREATE', 'patient', v_patient.id,
    'sensitive'::public.data_classification, 'Reception patient registration'
  );

  RETURN pg_catalog.jsonb_build_object(
    'id', v_patient.id, 'clinic_id', v_patient.clinic_id, 'name', v_patient.name,
    'phone', v_patient.phone, 'email', v_patient.email, 'status', v_patient.status,
    'created_at', v_patient.created_at
  );
END;
$function$;
ALTER FUNCTION public.create_reception_patient(UUID, TEXT, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_reception_patient(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_reception_patient(UUID, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_reception_patient(
  p_clinic_id UUID,
  p_patient_id UUID,
  p_changes JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth, pg_temp
SET row_security = off
AS $function$
DECLARE
  v_patient public.patients%ROWTYPE;
  v_name TEXT;
  v_first_name TEXT;
  v_last_name TEXT;
  v_phone TEXT;
  v_email TEXT;
  v_status TEXT;
BEGIN
  IF NOT private.user_has_role(p_clinic_id, 'receptionist'::public.user_role) THEN
    RAISE EXCEPTION 'Reception directory authorization required' USING ERRCODE = '42501';
  END IF;
  IF p_changes IS NULL OR pg_catalog.jsonb_typeof(p_changes) <> 'object'
     OR p_changes = '{}'::JSONB
     OR EXISTS (
       SELECT 1 FROM pg_catalog.jsonb_object_keys(p_changes) AS field(key)
       WHERE field.key NOT IN ('name', 'phone', 'email', 'status')
     ) THEN
    RAISE EXCEPTION 'Unsupported patient directory update fields' USING ERRCODE = '22023';
  END IF;
  SELECT patient.* INTO v_patient
  FROM public.patients AS patient
  WHERE patient.id = p_patient_id AND patient.clinic_id = p_clinic_id AND patient.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Patient not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_changes ? 'name' THEN
    v_name := pg_catalog.btrim(p_changes->>'name');
    IF v_name IS NULL OR pg_catalog.length(v_name) NOT BETWEEN 1 AND 200 THEN
      RAISE EXCEPTION 'Invalid patient name' USING ERRCODE = '22023';
    END IF;
    v_first_name := pg_catalog.split_part(v_name, ' ', 1);
    v_last_name := COALESCE(NULLIF(pg_catalog.btrim(pg_catalog.substr(v_name, pg_catalog.length(v_first_name) + 1)), ''), '');
  END IF;
  IF p_changes ? 'phone' THEN
    v_phone := NULLIF(pg_catalog.btrim(p_changes->>'phone'), '');
    IF pg_catalog.length(v_phone) > 50 THEN RAISE EXCEPTION 'Invalid patient phone' USING ERRCODE = '22023'; END IF;
    IF v_phone IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.patients AS existing
      WHERE existing.clinic_id = p_clinic_id AND existing.deleted_at IS NULL
        AND existing.id <> p_patient_id AND existing.phone = v_phone
    ) THEN RAISE EXCEPTION 'Patient contact already exists' USING ERRCODE = '23505'; END IF;
  END IF;
  IF p_changes ? 'email' THEN
    v_email := NULLIF(pg_catalog.btrim(p_changes->>'email'), '');
    IF v_email IS NOT NULL AND (
      pg_catalog.length(v_email) > 320
      OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ) THEN RAISE EXCEPTION 'Invalid patient email' USING ERRCODE = '22023'; END IF;
    IF v_email IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.patients AS existing
      WHERE existing.clinic_id = p_clinic_id AND existing.deleted_at IS NULL
        AND existing.id <> p_patient_id
        AND pg_catalog.lower(existing.email) = pg_catalog.lower(v_email)
    ) THEN RAISE EXCEPTION 'Patient contact already exists' USING ERRCODE = '23505'; END IF;
  END IF;
  IF p_changes ? 'status' THEN
    v_status := p_changes->>'status';
    IF v_status NOT IN ('active', 'inactive') THEN RAISE EXCEPTION 'Invalid patient status' USING ERRCODE = '22023'; END IF;
  END IF;

  UPDATE public.patients AS patient
  SET name = CASE WHEN p_changes ? 'name' THEN v_name ELSE patient.name END,
      first_name = CASE WHEN p_changes ? 'name' THEN v_first_name ELSE patient.first_name END,
      last_name = CASE WHEN p_changes ? 'name' THEN v_last_name ELSE patient.last_name END,
      phone = CASE WHEN p_changes ? 'phone' THEN v_phone ELSE patient.phone END,
      email = CASE WHEN p_changes ? 'email' THEN v_email ELSE patient.email END,
      status = CASE WHEN p_changes ? 'status' THEN v_status ELSE patient.status END,
      updated_at = pg_catalog.now()
  WHERE patient.id = p_patient_id AND patient.clinic_id = p_clinic_id
  RETURNING patient.* INTO v_patient;

  INSERT INTO public.data_access_logs (
    clinic_id, user_id, action, entity_type, entity_id, classification, reason
  ) VALUES (
    p_clinic_id, private.get_current_user_id(), 'UPDATE', 'patient', v_patient.id,
    'sensitive'::public.data_classification, 'Reception patient directory update'
  );

  RETURN pg_catalog.jsonb_build_object(
    'id', v_patient.id, 'clinic_id', v_patient.clinic_id, 'name', v_patient.name,
    'phone', v_patient.phone, 'email', v_patient.email, 'status', v_patient.status,
    'created_at', v_patient.created_at
  );
END;
$function$;
ALTER FUNCTION public.update_reception_patient(UUID, UUID, JSONB) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.update_reception_patient(UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_reception_patient(UUID, UUID, JSONB) TO authenticated;

COMMIT;
