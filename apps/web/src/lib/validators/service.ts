import { z } from 'zod';

export const serviceCategorySchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  name_ar: z.string().min(1, 'Arabic name is required').max(200),
  description: z.string().max(500).optional().or(z.literal('')),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6B7280'),
  sort_order: z.number().int().min(0).default(0),
});

export const serviceCategoryUpdateSchema = serviceCategorySchema.partial();

export type ServiceCategoryInput = z.infer<typeof serviceCategorySchema>;

export const serviceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  name_ar: z.string().min(1, 'Arabic name is required').max(200),
  description: z.string().max(1000).optional().or(z.literal('')),
  duration_minutes: z.number().int().min(1, 'Duration must be at least 1 minute').max(480),
  preparation_minutes: z.number().int().min(0).max(120).default(0),
  cleaning_minutes: z.number().int().min(0).max(120).default(0),
  before_buffer_minutes: z.number().int().min(0).max(120).default(0),
  after_buffer_minutes: z.number().int().min(0).max(120).default(0),
  price: z.number().min(0, 'Price must be 0 or more'),
  tax_percent: z.number().min(0).max(100).default(0),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#3B82F6'),
  category_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().default(true),
  booking_visibility: z.enum(['visible', 'hidden']).default('visible'),
  required_documents: z.string().max(500).optional().or(z.literal('')),
  requires_consent: z.boolean().default(false),
});

export const serviceUpdateSchema = serviceSchema.partial();

export type ServiceInput = z.infer<typeof serviceSchema>;
