import type { UsageCounterType } from '../types/billing';

/**
 * Default monthly quota limits per plan code.
 * NULL means unlimited; the billing module uses these only as a
 * fallback when a plan row lacks explicit quota columns.
 */
export const DEFAULT_PLAN_QUOTAS: Record<string, Partial<Record<UsageCounterType, number | null>>> = {
  starter: {
    doctors: 1,
    receptionists: 2,
    staff_users: 2,
    patients: null,
    appointments_per_month: 500,
    storage_bytes: 512 * 1024 * 1024,
    whatsapp_messages: 0,
    sms_messages: 0,
    emails: 500,
    api_requests: 1000,
    ai_credits: 0,
    custom_roles: 0,
    branches: 1,
  },
  professional: {
    doctors: 5,
    receptionists: 5,
    staff_users: 10,
    patients: null,
    appointments_per_month: 2000,
    storage_bytes: 2 * 1024 * 1024 * 1024,
    whatsapp_messages: 100,
    sms_messages: 100,
    emails: 5000,
    api_requests: 10000,
    ai_credits: 100,
    custom_roles: 2,
    branches: 2,
  },
  business: {
    doctors: null,
    receptionists: 10,
    staff_users: 20,
    patients: null,
    appointments_per_month: 10000,
    storage_bytes: 8 * 1024 * 1024 * 1024,
    whatsapp_messages: 1000,
    sms_messages: 500,
    emails: 20000,
    api_requests: 50000,
    ai_credits: 500,
    custom_roles: 5,
    branches: 5,
  },
  enterprise: {
    doctors: null,
    receptionists: null,
    staff_users: null,
    patients: null,
    appointments_per_month: null,
    storage_bytes: 32 * 1024 * 1024 * 1024,
    whatsapp_messages: null,
    sms_messages: null,
    emails: null,
    api_requests: null,
    ai_credits: null,
    custom_roles: null,
    branches: null,
  },
};

/** Usage counters tracked per billing month. */
export const USAGE_COUNTER_TYPES: UsageCounterType[] = [
  'doctors',
  'receptionists',
  'patients',
  'appointments',
  'storage_bytes',
  'whatsapp_messages',
  'sms_messages',
  'emails',
  'api_requests',
  'ai_credits',
];

/** Usage counter labels (English) for UI display. */
export const USAGE_COUNTER_LABELS: Record<UsageCounterType, string> = {
  doctors: 'Doctors',
  receptionists: 'Receptionists',
  patients: 'Patients',
  appointments: 'Appointments',
  storage_bytes: 'Storage',
  whatsapp_messages: 'WhatsApp messages',
  sms_messages: 'SMS messages',
  emails: 'Emails',
  api_requests: 'API requests',
  ai_credits: 'AI credits',
  appointments_per_month: 'Appointments per month',
  staff_users: 'Staff users',
  branches: 'Branches',
  custom_roles: 'Custom roles',
};

/** Known billing event types (payload `event_type` values). */
export const BILLING_EVENT_TYPES = {
  SUBSCRIPTION_CREATED: 'subscription.created',
  SUBSCRIPTION_UPDATED: 'subscription.updated',
  SUBSCRIPTION_CANCELLED: 'subscription.cancelled',
  SUBSCRIPTION_PAUSED: 'subscription.paused',
  SUBSCRIPTION_RESUMED: 'subscription.resumed',
  SUBSCRIPTION_ACTIVATED: 'subscription.activated',
  SUBSCRIPTION_EXPIRED: 'subscription.expired',
  SUBSCRIPTION_PAST_DUE: 'subscription.past_due',
  SUBSCRIPTION_SUSPENDED: 'subscription.suspended',
  SUBSCRIPTION_RENEWED: 'subscription.renewed',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',
  INVOICE_CREATED: 'invoice.created',
  INVOICE_PAID: 'invoice.paid',
  INVOICE_FAILED: 'invoice.failed',
  INVOICE_VOIDED: 'invoice.voided',
  CREDIT_NOTE_ISSUED: 'credit_note.issued',
  PLAN_CHANGED: 'plan.changed',
  WEBHOOK_RECEIVED: 'webhook.received',
  WEBHOOK_IGNORED: 'webhook.ignored',
  WEBHOOK_VERIFY_FAILED: 'webhook.verify_failed',
  IMPERSONATION_STARTED: 'impersonation.started',
  IMPERSONATION_ENDED: 'impersonation.ended',
  SECRET_ROTATED: 'secret.rotated',
} as const;

/** Default tax rate applied to invoices (Saudi Arabia VAT). */
export const DEFAULT_TAX_RATE = 0.15;

/** Default billing currency. */
export const DEFAULT_CURRENCY = 'USD';
