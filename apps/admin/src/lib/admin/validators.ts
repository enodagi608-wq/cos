import { z } from 'zod';

export const subscriptionActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('cancel'),
    subscriptionId: z.string().uuid(),
    cancelReason: z.enum(['too_expensive', 'missing_features', 'poor_support', 'switching_product', 'no_longer_needed', 'other']),
  }),
  z.object({
    action: z.literal('resume'),
    subscriptionId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('pause'),
    subscriptionId: z.string().uuid(),
    pauseReason: z.string().min(2).max(500),
    resumeAt: z.string().datetime().nullable().optional(),
  }),
  z.object({
    action: z.literal('change_plan'),
    subscriptionId: z.string().uuid(),
    planId: z.string().uuid(),
    billingInterval: z.enum(['monthly', 'yearly']),
  }),
]);

export const planSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(40).regex(/^[a-z0-9_]+$/),
  description: z.string().max(300).nullable().optional(),
  price_monthly: z.number().min(0).max(100000),
  price_yearly: z.number().min(0).max(1000000).nullable().optional(),
  max_doctors: z.number().int().min(0).nullable().optional(),
  max_receptionists: z.number().int().min(0).nullable().optional(),
  max_patients: z.number().int().min(0).nullable().optional(),
  max_services: z.number().int().min(0).nullable().optional(),
  max_branches: z.number().int().min(0).nullable().optional(),
  max_storage_mb: z.number().int().min(0).nullable().optional(),
  monthly_whatsapp: z.number().int().min(0).nullable().optional(),
  monthly_sms: z.number().int().min(0).nullable().optional(),
  monthly_emails: z.number().int().min(0).nullable().optional(),
  monthly_ai_credits: z.number().int().min(0).nullable().optional(),
  api_access: z.boolean().default(false),
  priority_support: z.boolean().default(false),
  is_active: z.boolean().default(true),
  is_public: z.boolean().default(false),
  sort_order: z.number().int().default(0),
});

export const announcementSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(2).max(120),
  title_ar: z.string().min(2).max(120),
  body: z.string().min(2).max(2000),
  body_ar: z.string().min(2).max(2000),
  severity: z.enum(['info', 'warning', 'critical']),
  starts_at: z.string().datetime().nullable().optional(),
  ends_at: z.string().datetime().nullable().optional(),
  is_active: z.boolean().default(true),
});

export const featureFlagSchema = z.object({
  id: z.string().uuid(),
  rollout_percent: z.number().int().min(0).max(100),
  is_enabled: z.boolean().optional(),
});

export const ticketStatusSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(['open', 'pending', 'resolved', 'closed']),
});

export const ticketReplySchema = z.object({
  ticketId: z.string().uuid(),
  message: z.string().min(1).max(4000),
});

export const impersonateSchema = z.object({
  targetUserId: z.string().uuid(),
  action: z.enum(['start', 'end']),
});

export const maintenanceSchema = z.object({
  component: z.string().min(1).max(60),
  status: z.enum(['operational', 'degraded', 'maintenance', 'outage']),
  message: z.string().min(2).max(500),
  expected_resolution: z.string().datetime().nullable().optional(),
});
