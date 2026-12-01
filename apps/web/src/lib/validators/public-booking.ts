import { z } from 'zod';

export const publicSlotsSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  doctor_id: z.string().uuid(),
  service_id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Invalid date format' }),
});

export type PublicSlotsInput = z.infer<typeof publicSlotsSchema>;

const phoneRegex = /^[+]?[\d\s()-]{7,20}$/;
const requiredConsent = z.boolean().refine(value => value === true, { message: 'This consent is required.' });

export const publicPatientInfoSchema = z.object({
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  phone: z.string().regex(phoneRegex, { message: 'Invalid phone number' }),
  email: z.string().email().optional().or(z.literal('')),
  notes: z.string().max(1000).optional().or(z.literal('')),
  consent_for_treatment: requiredConsent,
  consent_for_data_processing: requiredConsent,
});

export type PublicPatientInfo = z.infer<typeof publicPatientInfoSchema>;

export const publicBookingSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  doctor_id: z.string().uuid(),
  service_id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().datetime(),
  patient: publicPatientInfoSchema,
  idempotency_key: z.string().uuid(),
  source: z.literal('online_booking').default('online_booking'),
}).strict();

export type PublicBookingInput = z.infer<typeof publicBookingSchema>;

export const publicWaitlistSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  doctor_id: z.string().uuid(),
  service_id: z.string().uuid(),
  requested_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  patient: publicPatientInfoSchema,
  idempotency_key: z.string().uuid(),
}).strict();

export type PublicWaitlistInput = z.infer<typeof publicWaitlistSchema>;

export const publicReviewSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  appointment_id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional().or(z.literal('')),
}).strict();

export type PublicReviewInput = z.infer<typeof publicReviewSchema>;

export const publicSearchSchema = z.object({
  q: z.string().max(120).optional().default(''),
  location: z.string().max(120).optional(),
  governorate: z.string().max(100).optional(),
  area: z.string().max(100).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius_km: z.coerce.number().min(1).max(200).optional(),
  type: z.enum(['all', 'clinic', 'doctor', 'specialty', 'service']).default('all'),
  page: z.coerce.number().int().min(1).max(100).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(20),
});

export type PublicSearchInput = z.infer<typeof publicSearchSchema>;

export const bookingEventSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  event_type: z.enum([
    'wizard_started', 'step_specialty', 'step_doctor', 'step_service', 'step_date',
    'step_slots', 'step_patient_info', 'booking_submitted', 'booking_confirmed',
    'booking_failed', 'waitlist_joined',
  ]),
  event_data: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
}).strict();

export type BookingEventInput = z.infer<typeof bookingEventSchema>;

export const patientSignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(100),
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  phone: z.string().regex(phoneRegex, { message: 'Invalid phone number' }),
  clinic_slug: z.string().min(1).max(120).optional(),
  consent_for_treatment: z.boolean().default(false),
  consent_for_data_processing: z.boolean().default(false),
}).strict();

export type PatientSignupInput = z.infer<typeof patientSignupSchema>;

export const patientLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(100),
}).strict();

export type PatientLoginInput = z.infer<typeof patientLoginSchema>;

export const patientPreferencesSchema = z.object({
  communication_preferences: z.object({
    email: z.boolean(),
    sms: z.boolean(),
    whatsapp: z.boolean(),
  }),
  consent_for_contact: z.boolean(),
  governorate: z.string().max(100).nullable().optional(),
  area: z.string().max(100).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
}).strict();

export type PatientPreferencesInput = z.infer<typeof patientPreferencesSchema>;

export const patientRescheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().datetime(),
}).strict();

export type PatientRescheduleInput = z.infer<typeof patientRescheduleSchema>;

export const patientCancelSchema = z.object({
  reason: z.string().min(2).max(500),
}).strict();

export type PatientCancelInput = z.infer<typeof patientCancelSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
}).strict();

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  password: z.string().min(8).max(100),
  token_hash: z.string().min(1),
}).strict();

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
