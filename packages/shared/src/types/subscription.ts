export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'suspended'
  | 'paused'
  | 'cancelled'
  | 'expired';

export type BillingInterval = 'monthly' | 'yearly';

export type PaymentProvider = 'stripe' | 'myfatoorah' | 'paymob' | 'tap' | 'none';

export type CancelReason =
  | 'too_expensive'
  | 'missing_features'
  | 'poor_support'
  | 'switching_product'
  | 'no_longer_needed'
  | 'other';

export interface PlanQuotas {
  max_doctors: number | null;
  max_receptionists: number | null;
  max_patients: number | null;
  max_services: number | null;
  max_branches: number | null;
  max_storage_mb: number | null;
  monthly_whatsapp: number | null;
  monthly_sms: number | null;
  monthly_emails: number | null;
  monthly_ai_credits: number | null;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  max_doctors: number | null;
  max_patients: number | null;
  price_monthly: number;
  price_yearly: number | null;
  features: Record<string, boolean>;
  is_active: boolean;
  sort_order: number;
  max_receptionists: number | null;
  max_services: number | null;
  max_branches: number | null;
  max_storage_mb: number | null;
  monthly_whatsapp: number | null;
  monthly_sms: number | null;
  monthly_emails: number | null;
  monthly_ai_credits: number | null;
  api_access: boolean;
  priority_support: boolean;
  is_public: boolean;
}

export interface Subscription {
  id: string;
  clinic_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  cancelled_at: string | null;
  grace_period_end: string | null;
  provider: PaymentProvider;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  billing_interval: BillingInterval;
  paused_at: string | null;
  pause_reason: string | null;
  resume_at: string | null;
  cancel_reason: string | null;
  last_payment_at: string | null;
  next_payment_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionWithPlan extends Subscription {
  plan: Pick<
    SubscriptionPlan,
    | 'name'
    | 'code'
    | 'description'
    | 'price_monthly'
    | 'price_yearly'
    | 'sort_order'
    | 'is_public'
  > | null;
}
