import { z } from 'zod';

export const APPOINTMENT_STATUSES = [
  'draft', 'pending', 'confirmed', 'checked_in', 'waiting',
  'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled',
] as const;

export type AppointmentStatus = typeof APPOINTMENT_STATUSES[number];

export const VALID_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  draft: ['pending', 'cancelled'],
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['checked_in', 'cancelled', 'rescheduled', 'no_show'],
  checked_in: ['waiting', 'cancelled', 'no_show'],
  waiting: ['in_progress', 'cancelled', 'no_show'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
  rescheduled: ['pending', 'confirmed', 'cancelled'],
};

export function isValidTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export const createAppointmentSchema = z.object({
  doctor_id: z.string().uuid(),
  patient_id: z.string().uuid(),
  service_id: z.string().uuid(),
  start_time: z.string().datetime({ message: 'Invalid ISO datetime' }),
  end_time: z.string().datetime({ message: 'Invalid ISO datetime' }),
  notes: z.string().max(2000).optional().or(z.literal('')),
  source: z.string().max(50).default('reception'),
}).refine(d => new Date(d.end_time) > new Date(d.start_time), {
  message: 'End time must be after start time',
  path: ['end_time'],
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const updateAppointmentSchema = z.object({
  doctor_id: z.string().uuid().optional(),
  patient_id: z.string().uuid().optional(),
  service_id: z.string().uuid().optional(),
  start_time: z.string().datetime().optional(),
  end_time: z.string().datetime().optional(),
  notes: z.string().max(2000).optional().nullable(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  cancellation_reason: z.string().max(500).optional().nullable(),
});

export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;

export const appointmentQuerySchema = z.object({
  doctor_id: z.string().uuid().optional(),
  patient_id: z.string().uuid().optional(),
  status: z.string().optional(),
  date_from: z.string().optional(),
  date_to: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

export const slotQuerySchema = z.object({
  doctor_id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  service_id: z.string().uuid().optional(),
});

export const waitlistSchema = z.object({
  doctor_id: z.string().uuid(),
  patient_id: z.string().uuid(),
  service_id: z.string().uuid(),
  requested_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  notes: z.string().max(500).optional().or(z.literal('')),
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;
