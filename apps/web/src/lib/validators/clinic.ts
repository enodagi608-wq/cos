import { z } from 'zod';

export const clinicSettingsSchema = z.object({
  name: z.string().min(1, 'Clinic name is required').max(200),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().max(50).optional().or(z.literal('')),
  country: z.string().max(100).optional().or(z.literal('')),
  city: z.string().max(100).optional().or(z.literal('')),
  address: z.string().max(500).optional().or(z.literal('')),
  timezone: z.string().min(1, 'Timezone is required'),
  currency: z.string().min(1).max(10),
  language: z.enum(['ar', 'en']),
  slot_interval_minutes: z.number().int().min(5).max(120).default(15),
  cancellation_window_minutes: z.number().int().min(0).max(1440).default(120),
});

export type ClinicSettingsInput = z.infer<typeof clinicSettingsSchema>;

export const workingHoursSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  is_active: z.boolean().default(true),
});

export const bulkWorkingHoursSchema = z.object({
  workingHours: z.array(workingHoursSchema).min(1).max(7),
});

export type WorkingHoursInput = z.infer<typeof workingHoursSchema>;

export const holidaySchema = z.object({
  name: z.string().min(1, 'Holiday name is required').max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
  is_recurring: z.boolean().default(false),
});

export const holidayUpdateSchema = holidaySchema.partial();

export type HolidayInput = z.infer<typeof holidaySchema>;
