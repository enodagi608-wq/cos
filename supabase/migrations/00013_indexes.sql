-- COS Database: Performance Indexes

-- Appointments (heaviest table)
CREATE INDEX idx_appointments_calendar_lookup ON appointments (clinic_id, doctor_id, start_time, end_time);
CREATE INDEX idx_appointments_doctor_date ON appointments (doctor_id, start_time) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_patient_history ON appointments (patient_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_appointments_status_clinic ON appointments (clinic_id, status, start_time) WHERE deleted_at IS NULL;

-- Doctors
CREATE INDEX idx_doctors_clinic_active ON doctors (clinic_id) WHERE deleted_at IS NULL AND status = 'active';
CREATE INDEX idx_doctors_specialty ON doctors (specialty_id);

-- Patients
CREATE INDEX idx_patients_clinic_active ON patients (clinic_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_patients_phone_lookup ON patients (phone) WHERE phone IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_patients_name_search ON patients (clinic_id, first_name, last_name);
CREATE INDEX idx_patients_identity_hash ON patients (identity_hash) WHERE deleted_at IS NULL;

-- Medical Records
CREATE INDEX idx_medical_records_patient ON medical_records (patient_id, created_at DESC);
CREATE INDEX idx_medical_records_appointment ON medical_records (appointment_id);

-- Jobs Queue
CREATE INDEX idx_jobs_pending_scheduled ON jobs (status, scheduled_at) WHERE status = 'pending';
CREATE INDEX idx_jobs_type_status ON jobs (type, status);

-- Audit Logs
CREATE INDEX idx_audit_logs_clinic_time ON audit_logs (clinic_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);

-- Data Access Logs
CREATE INDEX idx_data_access_logs_lookup ON data_access_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_data_access_logs_user ON data_access_logs (user_id, created_at DESC);

-- Notifications
CREATE INDEX idx_notifications_user_pending ON notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_pending ON notifications (status) WHERE status = 'pending';

-- Conversations & Messages
CREATE INDEX idx_conversations_appointment ON conversations (appointment_id);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, created_at);

-- Waitlist
CREATE INDEX idx_waitlist_doctor_date ON waitlist (doctor_id, requested_date, status);

-- Subscriptions
CREATE INDEX idx_subscriptions_status ON subscriptions (status);
