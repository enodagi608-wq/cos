export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { csvResponse, pdfResponse } from '@/lib/reports/http';
import { csvFileName } from '@/lib/reports/csv';
import { pdfFileName } from '@/lib/reports/pdf';
import { buildReportPdf, truncateCell } from '@/lib/reports/pdf';
import { RevenueReportRow, revenueTotals, toRevenueCsvRows, toRevenuePdfRows } from '@/lib/reports/revenue';
import { startOfLocalDay, endOfLocalDay, addDays } from '@/lib/reports/dates';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!can(role).view('report')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to reports' }, { status: 403 });
    }

    const search = request.nextUrl.searchParams;
    const format = search.get('format') ?? 'csv';
    const from = search.get('from');
    const to = search.get('to');
    const status = search.get('status');

    if (!['csv', 'pdf'].includes(format)) return badRequest('format must be csv or pdf');

    const { data: clinic } = await supabase
      .from('clinics')
      .select('slug, timezone, currency')
      .eq('id', clinicId)
      .single();
    const timezone = clinic?.timezone ?? 'Asia/Beirut';

    const now = new Date();
    let fromIso = startOfLocalDay(addDays(now, -89), timezone).toISOString();
    let toIso = endOfLocalDay(now, timezone).toISOString();

    if (from) {
      const parsed = new Date(`${from}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return badRequest('Invalid from date');
      fromIso = startOfLocalDay(parsed, timezone).toISOString();
    }
    if (to) {
      const parsed = new Date(`${to}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return badRequest('Invalid to date');
      toIso = endOfLocalDay(parsed, timezone).toISOString();
    }
    if (fromIso > toIso) return badRequest('from must be before to');

    const rawLimit = Number(search.get('limit'));
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 5000) : null;

    let query = supabase
      .from('invoices')
      .select('invoice_number, status, currency, amount, subtotal, tax_amount, discount_amount, created_at, paid_at, due_at, plan_id')
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .gte('created_at', fromIso)
      .lt('created_at', toIso)
      .order('created_at', { ascending: true });

    if (status) query = query.eq('status', status);
    if (limit !== null) query = query.limit(limit);

    const { data, error } = await query;
    if (error) return internalError('Failed to load invoices');

    const planIds = [...new Set((data ?? []).map((i) => i.plan_id).filter(Boolean))] as string[];
    let planNames = new Map<string, string>();
    if (planIds.length > 0) {
      const { data: plans } = await supabase.from('subscription_plans').select('id, name').in('id', planIds);
      planNames = new Map((plans ?? []).map((p) => [p.id, p.name]));
    }

    const rows: RevenueReportRow[] = (data ?? []).map((i) => ({
      invoice_number: i.invoice_number,
      status: i.status,
      currency: i.currency,
      amount: Number(i.amount ?? 0),
      subtotal: Number(i.subtotal ?? 0),
      tax_amount: Number(i.tax_amount ?? 0),
      discount_amount: Number(i.discount_amount ?? 0),
      created_at: i.created_at,
      paid_at: i.paid_at,
      due_at: i.due_at,
      plan_name: i.plan_id ? (planNames.get(i.plan_id) ?? null) : null,
    }));

    const totals = revenueTotals(rows);
    const currency = clinic?.currency ?? 'USD';
    const slug = clinic?.slug ?? 'clinic';

    if (format === 'pdf') {
      const money = (v: number) => `${currency} ${v.toFixed(2)}`;
      const pdf = await buildReportPdf({
        title: 'Revenue Report',
        subtitle: `Invoices ${totals.count} | Total ${money(totals.total)} | Paid ${money(totals.paid)} | Unpaid ${money(totals.unpaid)}`,
        clinicName: clinic?.slug ?? 'Clinic',
        columns: [
          { header: 'Invoice #', width: 100 },
          { header: 'Status', width: 70 },
          { header: 'Issued', width: 80 },
          { header: 'Paid', width: 80 },
          { header: 'Plan', width: 80 },
          { header: 'Subtotal', width: 70, align: 'right' },
          { header: 'Tax', width: 60, align: 'right' },
          { header: 'Total', width: 70, align: 'right' },
        ],
        rows: toRevenuePdfRows(rows).map((cells) => ({
          cells: cells.map((c, i) => (i === 4 ? truncateCell(c) : c)),
        })),
        generatedAt: now,
      });
      return pdfResponse(pdf, pdfFileName('revenue', slug));
    }

    const csvRows = toRevenueCsvRows(rows);
    const columns = Object.keys(csvRows[0] ?? {}).map((key) => ({
      key,
      header: key,
      value: (row: Record<string, string>) => row[key],
    }));
    return csvResponse(columns, csvRows, csvFileName('revenue', slug));
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Revenue report failed:', error);
    return internalError();
  }
}
