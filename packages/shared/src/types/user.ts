export type UserRole = 'super_admin' | 'support' | 'owner' | 'manager' | 'receptionist' | 'doctor' | 'nurse';

export interface User {
  id: string;
  auth_uid: string | null;
  email: string;
  phone: string | null;
  display_name: string;
  avatar: string | null;
  status: string;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicUser {
  clinic_id: string;
  user_id: string;
  role: UserRole;
  is_owner: boolean;
  status: string;
  created_at: string;
}
