export interface Doctor {
  id: string;
  clinic_id: string;
  user_id: string | null;
  specialty_id: string | null;
  license_number: string | null;
  bio: string | null;
  status: string;
  color: string;
  max_daily_appointments: number;
  before_buffer_minutes: number;
  after_buffer_minutes: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DoctorWorkingHour {
  id: string;
  doctor_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export interface DoctorBreak {
  id: string;
  doctor_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  reason: string | null;
}

export interface DoctorHoliday {
  id: string;
  doctor_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
}
