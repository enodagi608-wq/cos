import { z } from 'zod';

export const doctorSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().max(50).optional().or(z.literal('')),
  license_number: z.string().max(100).optional().or(z.literal('')),
  specialty_id: z.string().uuid().optional().nullable(),
  biography: z.string().max(2000).optional().or(z.literal('')),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color').default('#2563EB'),
  max_daily_appointments: z.number().int().min(1).max(200).default(30),
  before_buffer_minutes: z.number().int().min(0).max(120).default(5),
  after_buffer_minutes: z.number().int().min(0).max(120).default(5),
  booking_visibility: z.enum(['visible', 'hidden', 'by_invitation']).default('visible'),
  online_booking_enabled: z.boolean().default(true),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  notes: z.string().max(2000).optional().or(z.literal('')),
});

export const doctorUpdateSchema = doctorSchema.partial();

export type DoctorInput = z.infer<typeof doctorSchema>;

export const doctorWorkingHoursSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  is_active: z.boolean().default(true),
});

export const doctorBreakSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().max(200).optional().or(z.literal('')),
});

export const doctorHolidaySchema = z.object({
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(500).optional().or(z.literal('')),
});

export const doctorServiceAssignmentSchema = z.object({
  service_id: z.string().uuid(),
  duration_minutes: z.number().int().min(1).max(480).optional(),
  price: z.number().min(0).optional(),
  before_buffer_minutes: z.number().int().min(0).max(120).optional(),
  after_buffer_minutes: z.number().int().min(0).max(120).optional(),
});
