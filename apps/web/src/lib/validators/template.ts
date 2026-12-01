import { z } from 'zod';

export const templateChannelSchema = z.enum(['email', 'sms', 'whatsapp', 'push']);

export const templateSchema = z.object({
  code: z
    .string()
    .min(2, 'Code must be at least 2 characters')
    .max(64)
    .regex(/^[a-z0-9_]+$/, 'Code must be lowercase letters, numbers, and underscores'),
  channel: templateChannelSchema,
  subject: z.string().max(200).optional().nullable(),
  body: z.string().min(1, 'Template body is required').max(10000),
  variables: z.array(z.string().min(1)).max(50).optional().default([]),
  is_active: z.boolean().optional().default(true),
});

export const templateUpdateSchema = templateSchema.partial().extend({
  id: z.string().uuid(),
});

export const whatsappConfigSchema = z.object({
  whatsapp_number: z.string().trim().min(6, 'Enter a valid WhatsApp phone number').max(32).optional().nullable(),
  phone_number_id: z.string().trim().min(1).max(64).optional().nullable(),
  business_account_id: z.string().trim().min(1).max(64).optional().nullable(),
  api_key: z.string().min(1).max(512).optional().nullable(),
  webhook_secret: z.string().min(1).max(128).optional().nullable(),
  is_active: z.boolean().optional().default(false),
  auto_notify_whatsapp: z.boolean().optional().default(true),
});
