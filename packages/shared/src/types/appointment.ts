export type AppointmentStatus =
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'waiting'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled';

export interface Appointment {
  id: string;
  appointment_number: string;
  clinic_id: string;
  doctor_id: string;
  patient_id: string;
  service_id: string;
  status: AppointmentStatus;
  start_time: string;
  end_time: string;
  buffer_start: string | null;
  buffer_end: string | null;
  total_occupied_minutes: number | null;
  timezone: string;
  notes: string | null;
  source: string;
  created_by: string | null;
  cancellation_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AvailableSlot {
  start_time: string;
  end_time: string;
  total_occupied_minutes: number;
}
