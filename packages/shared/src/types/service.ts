export interface Service {
  id: string;
  clinic_id: string;
  category_id: string | null;
  name: string;
  name_ar: string | null;
  description: string | null;
  duration_minutes: number;
  preparation_minutes: number;
  cleaning_minutes: number;
  before_buffer: number;
  after_buffer: number;
  color: string;
  price: number | null;
  active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ServiceCategory {
  id: string;
  clinic_id: string;
  name: string;
  name_ar: string | null;
  color: string | null;
}
