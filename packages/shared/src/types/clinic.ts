export type ClinicStatus = 'trial' | 'active' | 'suspended' | 'expired';

export interface Clinic {
  id: string;
  organization_id: string | null;
  name: string;
  slug: string;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  city: string | null;
  address: string | null;
  timezone: string;
  currency: string;
  language: string;
  status: ClinicStatus;
  is_demo: boolean;
  setup_completion: number;
  slot_interval_minutes: number;
  cancellation_window_minutes: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}
