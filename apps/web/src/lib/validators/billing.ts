import { z } from 'zod';
import { CANCEL_REASONS } from '../billing/engine';

export const changePlanSchema = z.object({
  plan_id: z.string().uuid(),
  billing_interval: z.enum(['monthly', 'yearly']).optional(),
  collect_payment: z.boolean().optional(),
});

export const cancelSubscriptionSchema = z.object({
  reason: z.enum(CANCEL_REASONS, {
    errorMap: () => ({ message: 'Please select a cancellation reason' }),
  }),
  at_period_end: z.boolean().optional().default(false),
});

export const pauseSubscriptionSchema = z.object({
  reason: z.string().min(2, 'Pause reason is required').max(200),
  resume_at: z.string().datetime().optional().nullable(),
});

export const resumeSubscriptionSchema = z.object({});

export const createSupportTicketSchema = z.object({
  subject: z.string().min(3, 'Subject is required').max(200),
  description: z.string().min(10, 'Describe the issue (at least 10 characters)').max(8000),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
});

export const replyTicketSchema = z.object({
  ticket_id: z.string().uuid(),
  body: z.string().min(1, 'Message is required').max(8000),
});

export const refundInvoiceSchema = z.object({
  amount: z.number().positive().optional(),
  reason: z.string().min(2).max(500).optional(),
});

export const issueCreditNoteSchema = z.object({
  invoice_id: z.string().uuid(),
  amount: z.number().positive(),
  reason: z.string().min(2, 'Reason is required').max(500),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum(['open', 'pending', 'resolved', 'closed']),
});
