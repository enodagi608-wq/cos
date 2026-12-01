import { z } from 'zod';

export const sendNotificationSchema = z
  .object({
    patient_id: z.string().uuid(),
    appointment_id: z.string().uuid().optional().nullable(),
    channel: z.enum(['email', 'sms', 'whatsapp']),
    template_id: z.string().uuid().optional().nullable(),
    title: z.string().min(1).max(200).optional(),
    body: z.string().min(1).max(4000).optional(),
    variables: z.record(z.string(), z.string()).optional().default({}),
  })
  .refine((data) => Boolean(data.template_id || (data.body && data.body.trim().length > 0)), {
    message: 'Either template_id or message body is required',
  });

export const reminderSettingsSchema = z.object({
  reminder_enabled: z.boolean().optional(),
  reminder_lead_times: z
    .array(z.number().int().min(5).max(10080))
    .min(1, 'At least one reminder lead time is required')
    .max(5)
    .optional(),
  reminder_channels: z.array(z.enum(['email', 'sms', 'whatsapp'])).min(1).max(3).optional(),
  send_confirmation: z.boolean().optional(),
  send_cancellation: z.boolean().optional(),
  send_reschedule: z.boolean().optional(),
  send_status_sms: z.boolean().optional(),
  send_status_whatsapp: z.boolean().optional(),
});

export const scheduleRemindersSchema = z.object({
  appointment_id: z.string().uuid(),
});

export const createConversationSchema = z.object({
  patient_id: z.string().uuid(),
  appointment_id: z.string().uuid().optional().nullable(),
});

export const sendMessageSchema = z.object({
  conversation_id: z.string().uuid(),
  content: z.string().min(1, 'Message content is required').max(4000),
  message_type: z.enum(['text', 'image', 'file', 'voice']).optional().default('text'),
  attachment_url: z.string().url().max(1000).optional().nullable(),
});

export const markMessagesReadSchema = z.object({
  conversation_id: z.string().uuid(),
});

export const jobRetrySchema = z.object({
  job_id: z.string().uuid(),
});
