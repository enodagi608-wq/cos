import { z } from 'zod';

export const patientSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().max(50).optional().or(z.literal('')),
  national_id: z.string().max(50).optional().or(z.literal('')),
  insurance_number: z.string().max(100).optional().or(z.literal('')),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date').optional().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other', 'unspecified']).default('unspecified'),
  nationality: z.string().max(100).optional().or(z.literal('')),
  language: z.enum(['ar', 'en']).default('ar'),
  preferred_communication: z.enum(['phone', 'email', 'sms', 'whatsapp']).default('phone'),
  address: z.string().max(500).optional().or(z.literal('')),
  city: z.string().max(100).optional().or(z.literal('')),
  country: z.string().max(100).optional().or(z.literal('')),
  notes: z.string().max(2000).optional().or(z.literal('')),
  tags: z.array(z.string().max(50)).max(20).default([]),
  emergency_contact_name: z.string().max(200).optional().or(z.literal('')),
  emergency_contact_phone: z.string().max(50).optional().or(z.literal('')),
  emergency_contact_relation: z.string().max(100).optional().or(z.literal('')),
  consent_for_treatment: z.boolean().default(false),
  consent_for_data_processing: z.boolean().default(false),
  privacy_opt_out_marketing: z.boolean().default(false),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const patientUpdateSchema = patientSchema.partial();

export type PatientInput = z.infer<typeof patientSchema>;

export const patientSearchSchema = z.object({
  q: z.string().min(1).max(200),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

export const patientMergeSchema = z.object({
  source_id: z.string().uuid(),
  target_id: z.string().uuid(),
}).refine(d => d.source_id !== d.target_id, { message: 'Cannot merge a patient with itself' });
