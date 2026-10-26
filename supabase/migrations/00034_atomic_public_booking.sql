-- COS Database: Atomic Public Booking RPC
-- Fixes the idempotency race condition in createPublicBooking() where the
-- idempotency key was checked BEFORE the appointment insert, allowing
-- concurrent requests with the same key to create duplicate appointments.
--
-- The RPC performs the idempotency insert + appointment insert in a single
-- database transaction. If the idempotency key already exists (23505),
-- the caller receives the existing appointment instead of creating a duplicate.

CREATE OR REPLACE FUNCTION create_public_booking_atomic(
  p_clinic_id       UUID,
  p_doctor_id       UUID,
  p_service_id      UUID,
  p_patient_id      UUID,
  p_start_time      TIMESTAMPTZ,
  p_end_time        TIMESTAMPTZ,
  p_notes           TEXT,
  p_source          TEXT,
  p_idempotency_key TEXT,
  p_ip_hash         TEXT
)
RETURNS TABLE (
  appointment_id UUID,
  appointment_number TEXT,
  status TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  confirmation_token TEXT,
  patient_id UUID,
  created BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  -- Idempotency lookup
  v_idem_exists BOOLEAN;
  v_idem_appt_id UUID;
  -- Existing appointment fields (fast path / race loss)
  v_exist_appt_id UUID;
  v_exist_appt_number TEXT;
  v_exist_appt_status TEXT;
  v_exist_appt_start_time TIMESTAMPTZ;
  v_exist_appt_end_time TIMESTAMPTZ;
  v_exist_appt_confirm TEXT;
  v_exist_appt_patient UUID;
  -- New appointment fields
  v_new_appt_id UUID;
  v_new_appt_number TEXT;
  v_new_confirmation TEXT;
  v_before_buffer INTEGER;
  v_after_buffer INTEGER;
  v_preparation INTEGER;
  v_cleaning INTEGER;
  v_total_occupied INTEGER;
BEGIN
  -- 1. Resolve service buffers (must exist + be public + clinic-scoped)
  SELECT
    COALESCE(ds.before_buffer_override, s.before_buffer, 0),
    COALESCE(ds.after_buffer_override, s.after_buffer, 0),
    COALESCE(s.preparation_minutes, 0),
    COALESCE(s.cleaning_minutes, 0)
  INTO v_before_buffer, v_after_buffer, v_preparation, v_cleaning
  FROM services s
  LEFT JOIN doctor_services ds
    ON ds.doctor_id = p_doctor_id AND ds.service_id = p_service_id
  WHERE s.id = p_service_id
    AND s.clinic_id = p_clinic_id
    AND s.is_public = TRUE
    AND s.active = TRUE
    AND s.deleted_at IS NULL;

  IF v_before_buffer IS NULL THEN
    RAISE EXCEPTION 'SERVICE_NOT_AVAILABLE';
  END IF;

  -- 2. Check for an existing idempotency key (fast path for duplicates)
  SELECT EXISTS (
    SELECT 1 FROM booking_idempotency b
    WHERE b.clinic_id = p_clinic_id
      AND b.idempotency_key = p_idempotency_key
  ) INTO v_idem_exists;

  IF v_idem_exists THEN
    SELECT b.appointment_id INTO v_idem_appt_id
    FROM booking_idempotency b
    WHERE b.clinic_id = p_clinic_id
      AND b.idempotency_key = p_idempotency_key;

    IF v_idem_appt_id IS NOT NULL THEN
      SELECT a.id, a.appointment_number, a.status, a.start_time, a.end_time,
             a.confirmation_token, a.patient_id
      INTO v_exist_appt_id, v_exist_appt_number, v_exist_appt_status,
           v_exist_appt_start_time, v_exist_appt_end_time,
           v_exist_appt_confirm, v_exist_appt_patient
      FROM appointments a
      WHERE a.id = v_idem_appt_id
        AND a.deleted_at IS NULL;

      IF FOUND THEN
        appointment_id := v_exist_appt_id;
        appointment_number := v_exist_appt_number;
        status := v_exist_appt_status;
        start_time := v_exist_appt_start_time;
        end_time := v_exist_appt_end_time;
        confirmation_token := v_exist_appt_confirm;
        patient_id := v_exist_appt_patient;
        created := FALSE;
        RETURN NEXT;
        RETURN;
      END IF;
    END IF;
  END IF;

  -- 3. Generate appointment number atomically
  v_new_appt_number := generate_appointment_number(p_clinic_id);

  -- 4. Generate confirmation token
  v_new_confirmation := gen_random_uuid()::TEXT;

  -- 5. Compute total occupied minutes (service + buffers)
  v_total_occupied :=
    EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60
    + v_preparation
    + v_cleaning
    + v_before_buffer
    + v_after_buffer;

  v_new_appt_id := gen_random_uuid();

  -- 6. Insert idempotency record FIRST (unique constraint on clinic_id + key).
  --    appointment_id is NULL here because the appointment row does not exist yet.
  --    The unique constraint on (clinic_id, idempotency_key) guards the race:
  --    if this fails with 23505, another concurrent request won the race.
  BEGIN
    INSERT INTO booking_idempotency (id, clinic_id, idempotency_key, appointment_id, ip_hash)
    VALUES (v_new_appt_id, p_clinic_id, p_idempotency_key, NULL, p_ip_hash);
  EXCEPTION WHEN unique_violation THEN
    -- Another concurrent request inserted the same key first.
    SELECT b.appointment_id INTO v_idem_appt_id
    FROM booking_idempotency b
    WHERE b.clinic_id = p_clinic_id
      AND b.idempotency_key = p_idempotency_key;

    IF v_idem_appt_id IS NOT NULL THEN
      SELECT a.id, a.appointment_number, a.status, a.start_time, a.end_time,
             a.confirmation_token, a.patient_id
      INTO v_exist_appt_id, v_exist_appt_number, v_exist_appt_status,
           v_exist_appt_start_time, v_exist_appt_end_time,
           v_exist_appt_confirm, v_exist_appt_patient
      FROM appointments a
      WHERE a.id = v_idem_appt_id
        AND a.deleted_at IS NULL;

      IF FOUND THEN
        appointment_id := v_exist_appt_id;
        appointment_number := v_exist_appt_number;
        status := v_exist_appt_status;
        start_time := v_exist_appt_start_time;
        end_time := v_exist_appt_end_time;
        confirmation_token := v_exist_appt_confirm;
        patient_id := v_exist_appt_patient;
        created := FALSE;
        RETURN NEXT;
        RETURN;
      END IF;
    END IF;

    RAISE EXCEPTION 'SLOT_UNAVAILABLE';
  END;

  -- 7. Insert the appointment. The exclusion constraint prevents double-booking.
  INSERT INTO appointments (
    id, clinic_id, doctor_id, patient_id, service_id,
    appointment_number, start_time, end_time,
    buffer_start, buffer_end,
    total_occupied_minutes, timezone, notes, source, confirmation_token, status
  ) VALUES (
    v_new_appt_id, p_clinic_id, p_doctor_id, p_patient_id, p_service_id,
    v_new_appt_number, p_start_time, p_end_time,
    p_start_time - v_before_buffer * INTERVAL '1 minute',
    p_end_time + v_after_buffer * INTERVAL '1 minute',
    v_total_occupied, 'UTC', p_notes, p_source, v_new_confirmation, 'pending'
  );

  -- 8. Link the idempotency record to the now-existing appointment.
  UPDATE booking_idempotency
  SET appointment_id = v_new_appt_id
  WHERE id = v_new_appt_id
    AND clinic_id = p_clinic_id
    AND idempotency_key = p_idempotency_key;

  appointment_id := v_new_appt_id;
  appointment_number := v_new_appt_number;
  status := 'pending';
  start_time := p_start_time;
  end_time := p_end_time;
  confirmation_token := v_new_confirmation;
  patient_id := p_patient_id;
  created := TRUE;
  RETURN NEXT;
  RETURN;
END;
$$;

COMMENT ON FUNCTION create_public_booking_atomic IS
  'Atomically creates a public booking with idempotency protection. Concurrent requests with the same key return the existing appointment.';

-- Only the service role may execute this function (prevents anon bypass).
REVOKE EXECUTE ON FUNCTION create_public_booking_atomic FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_public_booking_atomic TO postgres, service_role;
