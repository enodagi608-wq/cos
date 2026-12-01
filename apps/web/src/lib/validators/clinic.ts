import { z } from 'zod';
import { isLebanonCountry, isWithinLebanonBounds } from '@/lib/lebanon/areas';

export const clinicSettingsSchema = z
  .object({
    name: z.string().min(1, 'Clinic name is required').max(200),
    email: z.string().email('Invalid email').optional().or(z.literal('')),
    phone: z.string().max(50).optional().or(z.literal('')),
    country: z
      .string()
      .max(100)
      .optional()
      .or(z.literal(''))
      .refine((val) => !val || isLebanonCountry(val), {
        message: 'COS operates exclusively in Lebanon',
      }),
    governorate: z.string().max(100).optional().or(z.literal('')),
    area: z.string().max(100).optional().or(z.literal('')),
    city: z.string().max(100).optional().or(z.literal('')),
    address: z.string().max(500).optional().or(z.literal('')),
    map_lat: z.number().min(33.04, 'Latitude must be within Lebanon (33.04–34.72)').max(34.72, 'Latitude must be within Lebanon (33.04–34.72)').nullable().optional(),
    map_lng: z.number().min(35.05, 'Longitude must be within Lebanon (35.05–36.68)').max(36.68, 'Longitude must be within Lebanon (35.05–36.68)').nullable().optional(),
    timezone: z.string().min(1, 'Timezone is required'),
    currency: z.string().min(1).max(10),
    language: z.enum(['ar', 'en']),
    slot_interval_minutes: z.number().int().min(5).max(120).default(15),
    cancellation_window_minutes: z.number().int().min(0).max(1440).default(120),
  })
  .superRefine((data, ctx) => {
    const hasLat = typeof data.map_lat === 'number' && !Number.isNaN(data.map_lat);
    const hasLng = typeof data.map_lng === 'number' && !Number.isNaN(data.map_lng);
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasLat ? 'map_lng' : 'map_lat'],
        message: 'Provide both latitude and longitude coordinates',
      });
    } else if (hasLat && hasLng && !isWithinLebanonBounds(data.map_lat!, data.map_lng!)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['map_lat'],
        message: 'GPS coordinates must fall within Lebanon',
      });
    }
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
