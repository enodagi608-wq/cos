import { describe, expect, it } from 'vitest';
import {
  computeInvoiceTotals,
  formatInvoiceNumber,
  formatBillingPeriodLabel,
  buildPlanItems,
} from '../invoices';

describe('billing invoices: totals', () => {
  it('computes subtotal, tax and grand total', () => {
    const totals = computeInvoiceTotals(
      [
        { description: 'line 1', quantity: 1, unit_price: 100, amount: 100 },
        { description: 'line 2', quantity: 2, unit_price: 50, amount: 100 },
      ],
      0.15,
      0,
    );
    expect(totals.subtotal).toBe(200);
    expect(totals.tax_amount).toBe(30);
    expect(totals.amount).toBe(230);
  });

  it('applies discounts before tax', () => {
    const totals = computeInvoiceTotals([{ description: 'x', quantity: 1, unit_price: 100, amount: 100 }], 0.15, 20);
    expect(totals.discount_amount).toBe(20);
    expect(totals.tax_amount).toBe(12);
    expect(totals.amount).toBe(92);
  });

  it('caps discount at the subtotal', () => {
    const totals = computeInvoiceTotals([{ description: 'x', quantity: 1, unit_price: 50, amount: 50 }], 0.15, 999);
    expect(totals.discount_amount).toBe(50);
    expect(totals.amount).toBe(0);
  });

  it('defaults to the platform tax rate', () => {
    const totals = computeInvoiceTotals([{ description: 'x', quantity: 1, unit_price: 100, amount: 100 }]);
    expect(totals.tax_amount).toBe(15);
  });
});

describe('billing invoices: numbering and labels', () => {
  it('formats invoice numbers with year and zero padding', () => {
    expect(formatInvoiceNumber(2026, 1)).toBe('INV-2026-000001');
    expect(formatInvoiceNumber(2026, 12345)).toBe('INV-2026-012345');
  });

  it('formats billing period labels', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-02-01T00:00:00Z');
    expect(formatBillingPeriodLabel('monthly', start, end)).toBe(
      'Monthly subscription (2026-01-01 - 2026-02-01)',
    );
    expect(formatBillingPeriodLabel('yearly', start, end)).toContain('Yearly subscription');
  });

  it('builds a single plan line item', () => {
    const items = buildPlanItems({ name: 'Professional' }, 'monthly', new Date('2026-01-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z'), 29);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ quantity: 1, unit_price: 29, amount: 29 });
    expect(items[0]!.description).toContain('Professional');
  });
});
