import type { BillingInterval, InvoiceItem, SubscriptionPlan } from '@cos/shared';
import { DEFAULT_TAX_RATE } from '@cos/shared';
import { getServiceClient } from '@/lib/supabase/service';
import { computePeriodDates, roundMoney } from './engine';

/**
 * Invoice generation: numbering, totals/tax, lifecycle transitions,
 * credit notes and refunds. All financial writes go through here.
 */

export interface InvoiceTotals {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  amount: number;
}

export function computeInvoiceTotals(
  items: InvoiceItem[],
  taxRate: number = DEFAULT_TAX_RATE,
  discount = 0,
): InvoiceTotals {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.amount, 0));
  const discountAmount = roundMoney(Math.min(discount, subtotal));
  const taxAmount = roundMoney((subtotal - discountAmount) * taxRate);
  const amount = roundMoney(subtotal - discountAmount + taxAmount);
  return { subtotal, discount_amount: discountAmount, tax_amount: taxAmount, amount };
}

/** Human-friendly invoice number: INV-2026-000123 */
export function formatInvoiceNumber(year: number, seq: number): string {
  return `INV-${year}-${String(seq).padStart(6, '0')}`;
}

/** Simple period description for invoice line items. */
export function formatBillingPeriodLabel(interval: BillingInterval, start: Date, end: Date): string {
  const fmt = (d: Date): string => d.toISOString().slice(0, 10);
  return interval === 'monthly' ? `Monthly subscription (${fmt(start)} - ${fmt(end)})` : `Yearly subscription (${fmt(start)} - ${fmt(end)})`;
}

export function buildPlanItems(
  plan: Pick<SubscriptionPlan, 'name'>,
  interval: BillingInterval,
  start: Date,
  end: Date,
  price: number,
): InvoiceItem[] {
  return [
    {
      description: `${plan.name} — ${formatBillingPeriodLabel(interval, start, end)}`,
      quantity: 1,
      unit_price: price,
      amount: roundMoney(price),
    },
  ];
}

export async function nextInvoiceNumber(supabase: ReturnType<typeof getServiceClient>): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `INV-${year}-`;
  const { data, error } = await supabase
    .from('invoices')
    .select('invoice_number')
    .like('invoice_number', `${prefix}%`)
    .order('invoice_number', { ascending: false })
    .limit(1);

  if (error) throw error;

  let seq = 1;
  const last = (data ?? [])[0]?.invoice_number as string | null;
  if (last) {
    const match = /^INV-\d{4}-(\d{6})$/.exec(last);
    if (match && match[1]) seq = Number(match[1]) + 1;
  }
  return formatInvoiceNumber(year, seq);
}

export interface CreateInvoiceInput {
  clinic_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  interval: BillingInterval | null;
  items: InvoiceItem[];
  currency?: string;
  taxRate?: number;
  discount?: number;
  note?: string;
  dueInDays?: number;
}

export interface CreatedInvoice {
  id: string;
  invoice_number: string;
  amount: number;
}

/** Create a pending invoice; numbering is retried once on unique conflict. */
export async function createInvoice(input: CreateInvoiceInput, supabase = getServiceClient()): Promise<CreatedInvoice> {
  const totals = computeInvoiceTotals(input.items, input.taxRate ?? DEFAULT_TAX_RATE, input.discount ?? 0);
  const dueAt = new Date(Date.now() + (input.dueInDays ?? 7) * 24 * 60 * 60 * 1000);

  const build = async (): Promise<CreatedInvoice> => {
    const invoiceNumber = await nextInvoiceNumber(supabase);
    const { data, error } = await supabase
      .from('invoices')
      .insert({
        clinic_id: input.clinic_id,
        subscription_id: input.subscription_id,
        plan_id: input.plan_id,
        invoice_number: invoiceNumber,
        billing_interval: input.interval,
        items: input.items,
        subtotal: totals.subtotal,
        tax_amount: totals.tax_amount,
        discount_amount: totals.discount_amount,
        amount: totals.amount,
        currency: input.currency ?? 'USD',
        status: 'pending',
        due_at: dueAt.toISOString(),
        note: input.note ?? null,
      })
      .select('id, invoice_number, amount')
      .single();

    if (error) throw error;
    return data as CreatedInvoice;
  };

  try {
    return await build();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (message.includes('duplicate') && message.includes('invoice_number')) {
      return build();
    }
    throw error;
  }
}

export interface MarkPaidInput {
  payment_method?: string | null;
  paid_via?: string;
  provider_payment_id?: string | null;
  provider_invoice_id?: string | null;
}

/** Mark an invoice paid and advance the subscription period timestamps. */
export async function markInvoicePaid(
  invoiceId: string,
  input: MarkPaidInput = {},
  supabase = getServiceClient(),
): Promise<void> {
  const { data: invoice, error: fetchError } = await supabase
    .from('invoices')
    .select('id, subscription_id, status, billing_interval, created_at')
    .eq('id', invoiceId)
    .single();
  if (fetchError) throw fetchError;
  if (invoice?.status === 'paid') return;

  const { error } = await supabase
    .from('invoices')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      payment_method: input.payment_method ?? null,
      paid_via: input.paid_via ?? 'provider',
      provider_payment_id: input.provider_payment_id ?? null,
      provider_invoice_id: input.provider_invoice_id ?? null,
    })
    .eq('id', invoiceId);
  if (error) throw error;

  if (invoice?.subscription_id) {
    const now = new Date();
    const current = await supabase
      .from('subscriptions')
      .select('current_period_start, current_period_end, billing_interval')
      .eq('id', invoice.subscription_id)
      .single();
    const currentData = current.data as { current_period_start: string; current_period_end: string; billing_interval: BillingInterval } | null;

    const nextStart = currentData && new Date(currentData.current_period_end) > now
      ? new Date(currentData.current_period_end)
      : now;
    const interval = currentData?.billing_interval ?? invoice.billing_interval ?? 'monthly';
    const nextEnd = computePeriodDates(interval, nextStart).end;

    await supabase
      .from('subscriptions')
      .update({
        status: 'active',
        current_period_start: nextStart.toISOString(),
        current_period_end: nextEnd.toISOString(),
        last_payment_at: now.toISOString(),
        next_payment_at: nextEnd.toISOString(),
        cancelled_at: null,
        cancel_reason: null,
        grace_period_end: null,
        paused_at: null,
        pause_reason: null,
        resume_at: null,
      })
      .eq('id', invoice.subscription_id);
  }
}

export async function markInvoiceFailed(
  invoiceId: string,
  supabase = getServiceClient(),
): Promise<void> {
  await supabase
    .from('invoices')
    .update({ status: 'failed', failed_at: new Date().toISOString() })
    .eq('id', invoiceId);
}

export async function voidInvoice(invoiceId: string, supabase = getServiceClient()): Promise<void> {
  await supabase.from('invoices').update({ status: 'void' }).eq('id', invoiceId);
}

export interface RefundInvoiceInput {
  amount?: number;
  reason?: string;
}

/** Refund a paid invoice: issue credit note + mark invoice refunded. */
export async function refundInvoice(
  invoiceId: string,
  input: RefundInvoiceInput = {},
  supabase = getServiceClient(),
): Promise<void> {
  const { data: invoice } = await supabase
    .from('invoices')
    .select('id, clinic_id, amount, status, refund_amount')
    .eq('id', invoiceId)
    .single();

  if (!invoice) throw new Error('Invoice not found');
  const refundAmount = input.amount === undefined ? Number(invoice.amount) : input.amount;

  await supabase.from('credit_notes').insert({
    invoice_id: invoiceId,
    clinic_id: invoice.clinic_id,
    amount: refundAmount,
    reason: input.reason ?? 'Refund',
    status: 'issued',
  });

  await supabase
    .from('invoices')
    .update({
      status: 'refunded',
      refunded_at: new Date().toISOString(),
      refund_amount: roundMoney(refundAmount),
    })
    .eq('id', invoiceId);
}

export interface IssueCreditNoteInput {
  invoice_id: string;
  clinic_id: string;
  amount: number;
  reason: string;
}

export async function issueCreditNote(
  input: IssueCreditNoteInput,
  supabase = getServiceClient(),
): Promise<void> {
  await supabase.from('credit_notes').insert({
    invoice_id: input.invoice_id,
    clinic_id: input.clinic_id,
    amount: roundMoney(input.amount),
    reason: input.reason,
    status: 'issued',
  });
}
