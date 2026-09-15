import { describe, expect, it } from 'vitest';
import {
  changePlanSchema,
  cancelSubscriptionSchema,
  pauseSubscriptionSchema,
  createSupportTicketSchema,
  replyTicketSchema,
  refundInvoiceSchema,
  issueCreditNoteSchema,
  updateTicketStatusSchema,
} from '../billing';

describe('billing validators', () => {
  it('changePlanSchema accepts a plan id', () => {
    const result = changePlanSchema.safeParse({ plan_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' });
    expect(result.success).toBe(true);
    expect(result.success && result.data.billing_interval).toBeUndefined();
  });

  it('changePlanSchema rejects non-uuid plan ids', () => {
    expect(changePlanSchema.safeParse({ plan_id: 'not-a-uuid' }).success).toBe(false);
  });

  it('cancelSubscriptionSchema requires a known reason and defaults at_period_end', () => {
    const ok = cancelSubscriptionSchema.safeParse({ reason: 'too_expensive' });
    expect(ok.success).toBe(true);
    expect(ok.success && ok.data.at_period_end).toBe(false);
    expect(cancelSubscriptionSchema.safeParse({ reason: 'made_up' }).success).toBe(false);
  });

  it('pauseSubscriptionSchema validates reason length and datetime', () => {
    expect(pauseSubscriptionSchema.safeParse({ reason: 'x' }).success).toBe(false);
    expect(pauseSubscriptionSchema.safeParse({ reason: 'Holiday' }).success).toBe(true);
    expect(
      pauseSubscriptionSchema.safeParse({ reason: 'Holiday', resume_at: 'not-a-date' }).success,
    ).toBe(false);
    expect(
      pauseSubscriptionSchema.safeParse({ reason: 'Holiday', resume_at: '2026-09-01T00:00:00Z' }).success,
    ).toBe(true);
  });

  it('createSupportTicketSchema enforces description length and priority default', () => {
    const result = createSupportTicketSchema.safeParse({ subject: 'App broken', description: 'Cannot open the dashboard' });
    expect(result.success).toBe(true);
    expect(result.success && result.data.priority).toBe('medium');
    expect(createSupportTicketSchema.safeParse({ subject: 'x', description: 'short' }).success).toBe(false);
  });

  it('replyTicketSchema requires ticket id and body', () => {
    expect(replyTicketSchema.safeParse({ ticket_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', body: '' }).success).toBe(false);
    expect(
      replyTicketSchema.safeParse({ ticket_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', body: 'hi there' }).success,
    ).toBe(true);
  });

  it('refundInvoiceSchema allows partial amounts', () => {
    expect(refundInvoiceSchema.safeParse({ amount: 25.5, reason: 'overcharged' }).success).toBe(true);
    expect(refundInvoiceSchema.safeParse({ amount: 0 }).success).toBe(false);
    expect(refundInvoiceSchema.safeParse({}).success).toBe(true);
  });

  it('issueCreditNoteSchema requires positive amount and reason', () => {
    expect(issueCreditNoteSchema.safeParse({ invoice_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', amount: 10, reason: 'adjust' }).success).toBe(true);
    expect(issueCreditNoteSchema.safeParse({ invoice_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', amount: -1, reason: 'adjust' }).success).toBe(false);
  });

  it('updateTicketStatusSchema restricts to known statuses', () => {
    expect(updateTicketStatusSchema.safeParse({ status: 'resolved' }).success).toBe(true);
    expect(updateTicketStatusSchema.safeParse({ status: 'exploded' }).success).toBe(false);
  });
});
