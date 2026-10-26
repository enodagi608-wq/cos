import type { BillingInterval, PaymentProvider } from './subscription';

export type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'failed' | 'void' | 'refunded';

export interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface Invoice {
  id: string;
  clinic_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  invoice_number: string | null;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  billing_interval: BillingInterval | null;
  items: InvoiceItem[];
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  due_at: string | null;
  paid_at: string | null;
  failed_at: string | null;
  refunded_at: string | null;
  refund_amount: number;
  pdf_url: string | null;
  provider_invoice_id: string | null;
  provider_payment_id: string | null;
  payment_method: string | null;
  paid_via: string;
  note: string | null;
  created_at: string;
}

export interface CreditNote {
  id: string;
  invoice_id: string;
  clinic_id: string;
  amount: number;
  reason: string;
  status: string;
  created_by: string | null;
  created_at: string;
}

export interface PaymentAttempt {
  id: string;
  invoice_id: string;
  clinic_id: string;
  provider: PaymentProvider;
  amount: number;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  provider_payment_id: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type UsageCounterType =
  | 'doctors'
  | 'receptionists'
  | 'staff_users'
  | 'patients'
  | 'appointments'
  | 'appointments_per_month'
  | 'storage_bytes'
  | 'whatsapp_messages'
  | 'sms_messages'
  | 'emails'
  | 'api_requests'
  | 'ai_credits'
  | 'branches'
  | 'custom_roles';

export interface UsageCounter {
  id: string;
  clinic_id: string;
  counter_type: UsageCounterType;
  period_start: string;
  period_end: string;
  quantity: number;
  updated_at: string;
}

export interface FeatureFlag {
  id: string;
  key: string;
  label: string;
  description: string | null;
  enabled: boolean;
  rollout_percent: number;
  created_at: string;
  updated_at: string;
}

export type AnnouncementSeverity = 'info' | 'warning' | 'critical';

export interface Announcement {
  id: string;
  title: string;
  title_ar: string | null;
  body: string;
  body_ar: string | null;
  severity: AnnouncementSeverity;
  starts_at: string;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface SupportTicket {
  id: string;
  clinic_id: string | null;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignee_id: string | null;
  created_by: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportTicketMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_type: 'clinic' | 'support';
  body: string;
  attachments: unknown[];
  created_at: string;
}

export interface ImpersonationSession {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  clinic_id: string | null;
  reason: string | null;
  started_at: string;
  ended_at: string | null;
  access_log_id: string | null;
  created_at: string;
}

export type SystemStatusValue = 'operational' | 'degraded' | 'maintenance';

export interface SystemStatus {
  id: string;
  component: string;
  status: SystemStatusValue;
  message: string | null;
  message_ar: string | null;
  started_at: string;
  ends_at: string | null;
  updated_at: string;
}

export interface PlatformEvent {
  id: string;
  event_type: string;
  severity: string;
  actor_id: string | null;
  clinic_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface PaymentProviderAccount {
  id: string;
  provider: PaymentProvider;
  label: string;
  test_mode: boolean;
  is_active: boolean;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BillingEvent {
  id: string;
  clinic_id: string | null;
  subscription_id: string | null;
  event_type: string;
  provider: PaymentProvider;
  provider_event_id: string | null;
  payload: Record<string, unknown>;
  status: 'received' | 'processed' | 'failed' | 'ignored';
  error_message: string | null;
  created_at: string;
}
