import { z } from 'zod';
import { isLebanonCountry, LEBANON_TIMEZONE } from './lebanon';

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

export const clinicCreateSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/).optional(),
  email: z.string().email().nullable().optional().or(z.literal('')),
  phone: z.string().max(40).nullable().optional(),
  governorate: z.string().max(80).nullable().optional(),
  area: z.string().max(80).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  country: z
    .string()
    .max(80)
    .nullable()
    .optional()
    .refine((val) => isLebanonCountry(val), {
      message: 'COS currently operates exclusively in Lebanon',
    }),
  timezone: z.string().min(2).max(60).default(LEBANON_TIMEZONE),
  status: z.enum(['trial', 'active', 'suspended', 'expired']).default('active'),
  is_published: z.boolean().default(true),
  planId: z.string().uuid().optional().or(z.literal('')),
});

export const clinicUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().nullable().optional().or(z.literal('')),
  phone: z.string().max(40).nullable().optional(),
  governorate: z.string().max(80).nullable().optional(),
  area: z.string().max(80).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  country: z
    .string()
    .max(80)
    .nullable()
    .optional()
    .refine((val) => isLebanonCountry(val), {
      message: 'COS currently operates exclusively in Lebanon',
    }),
  address: z.string().max(240).nullable().optional(),
  timezone: z.string().min(2).max(60).optional(),
  status: z.enum(['trial', 'active', 'suspended', 'expired']).optional(),
  is_published: z.boolean().optional(),
});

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

export const featureFlagCreateSchema = z.object({
  key: z.string().min(2).max(80).regex(/^[a-z0-9_.-]+$/),
  label: z.string().min(2).max(120),
  description: z.string().max(400).nullable().optional(),
  enabled: z.boolean().default(true),
  rollout_percent: z.number().int().min(0).max(100).default(100),
});

export const manualPaymentCreateSchema = z.object({
  clinicId: z.string().uuid(),
  amount: z.number().positive().max(100000000),
  currency: z.enum(['USD', 'LBP']).default('USD'),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'card', 'manual']).default('manual'),
  note: z.string().max(500).nullable().optional(),
  activateSubscription: z.boolean().default(true),
});

export const paymentPatchSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('invoice_status'),
    invoiceId: z.string().uuid(),
    status: z.enum(['paid', 'refunded', 'void']),
  }),
  z.object({
    type: z.literal('provider_toggle'),
    providerId: z.string().uuid(),
    is_active: z.boolean().optional(),
    test_mode: z.boolean().optional(),
  }),
]);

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

const safeLogoUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(4000)
  .refine((val) => {
    if (val.startsWith('/') && !val.startsWith('//')) return true;
    if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Logo URL must be a relative path (/...), https:// URL, or base64 PNG/JPEG/WEBP image');

export const platformShortcutSchema = z
  .object({
    id: z.string().trim().min(1).max(60),
    name: z.string().trim().min(1).max(50),
    short_name: z.string().trim().min(1).max(20),
    description: z.string().trim().max(120).default(''),
    url: z
      .string()
      .trim()
      .regex(/^\/[a-zA-Z0-9/_-]*$/, 'Shortcut URL must be a valid relative path starting with /'),
    icon: z
      .string()
      .trim()
      .regex(/^\/[a-zA-Z0-9/._-]+$/, 'Shortcut icon must be a valid relative asset path')
      .default('/pwa-192x192.png'),
  })
  .strict();

export const managedServiceSchema = z
  .object({
    id: z.string().trim().min(1).max(60),
    name_en: z.string().trim().min(1).max(80),
    name_ar: z.string().trim().min(1).max(80),
    category: z.string().trim().min(1).max(60),
    default_duration_minutes: z.number().int().min(5).max(240),
    active: z.boolean().default(true),
  })
  .strict();

export const helpFaqSchema = z
  .object({
    id: z.string().trim().min(1).max(60),
    question_en: z.string().trim().min(1).max(240),
    question_ar: z.string().trim().min(1).max(240),
    answer_en: z.string().trim().min(1).max(2000),
    answer_ar: z.string().trim().min(1).max(2000),
    active: z.boolean().default(true),
  })
  .strict();

export const platformSettingsUpdateSchema = z
  .object({
    platform_name: z.string().trim().min(1).max(60),
    short_name: z.string().trim().min(1).max(12),
    tagline_en: z.string().trim().max(120).default(''),
    tagline_ar: z.string().trim().max(120).default(''),
    logo_url: safeLogoUrlSchema,
    theme_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex theme color'),
    background_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex background color'),
    support_email: z.union([z.string().email().max(160), z.literal('')]).default(''),
    support_phone: z.string().trim().max(40).default(''),
    rules_en: z.string().max(10000).default(''),
    rules_ar: z.string().max(10000).default(''),
    privacy_en: z.string().max(10000).default(''),
    privacy_ar: z.string().max(10000).default(''),
    help_title_en: z.string().trim().max(120).default('Help & Support Center'),
    help_title_ar: z.string().trim().max(120).default('مركز المساعدة والدعم'),
    help_content_en: z.string().max(4000).default(''),
    help_content_ar: z.string().max(4000).default(''),
    help_faqs: z.array(helpFaqSchema).max(50).default([]),
    managed_services: z.array(managedServiceSchema).max(100).default([]),
    pwa_shortcuts: z.array(platformShortcutSchema).max(8).default([]),
  })
  .strict();

