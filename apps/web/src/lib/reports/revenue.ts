/**
 * Revenue report: pure mappers from invoice rows to CSV/PDF rows.
 */

export interface RevenueReportRow {
  invoice_number: string | null;
  status: string | null;
  currency: string | null;
  amount: number;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  created_at: string | null;
  paid_at: string | null;
  due_at: string | null;
  plan_name: string | null;
}

export const REVENUE_REPORT_HEADERS = [
  'Invoice #',
  'Status',
  'Issued',
  'Paid',
  'Due',
  'Plan',
  'Subtotal',
  'Tax',
  'Discount',
  'Total',
  'Currency',
] as const;

export interface RevenueReportTotals {
  count: number;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paid: number;
  unpaid: number;
  void: number;
}

export function revenueTotals(rows: RevenueReportRow[]): RevenueReportTotals {
  const totals: RevenueReportTotals = { count: rows.length, subtotal: 0, tax: 0, discount: 0, total: 0, paid: 0, unpaid: 0, void: 0 };
  for (const row of rows) {
    totals.subtotal += row.subtotal;
    totals.tax += row.tax_amount;
    totals.discount += row.discount_amount;
    totals.total += row.amount;
    if (row.status === 'paid') totals.paid += row.amount;
    else if (row.status === 'void') totals.void += row.amount;
    else totals.unpaid += row.amount;
  }
  return totals;
}

export function toRevenueCsvRows(rows: RevenueReportRow[]): Array<Record<string, string>> {
  return rows.map((row) => ({
    'Invoice #': row.invoice_number ?? '',
    Status: row.status ?? '',
    Issued: row.created_at?.slice(0, 10) ?? '',
    Paid: row.paid_at?.slice(0, 10) ?? '',
    Due: row.due_at?.slice(0, 10) ?? '',
    Plan: row.plan_name ?? '',
    Subtotal: row.subtotal.toFixed(2),
    Tax: row.tax_amount.toFixed(2),
    Discount: row.discount_amount.toFixed(2),
    Total: row.amount.toFixed(2),
    Currency: row.currency ?? '',
  }));
}

export function toRevenuePdfRows(rows: RevenueReportRow[]): string[][] {
  return rows.map((row) => [
    row.invoice_number ?? '',
    row.status ?? '',
    row.created_at?.slice(0, 10) ?? '',
    row.paid_at?.slice(0, 10) ?? '',
    row.plan_name ?? '',
    row.subtotal.toFixed(2),
    row.tax_amount.toFixed(2),
    row.amount.toFixed(2),
  ]);
}
