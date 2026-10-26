export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { csvResponse, pdfResponse, first } from '@/lib/reports/http';
import { csvFileName } from '@/lib/reports/csv';
import { pdfFileName } from '@/lib/reports/pdf';
import { buildReportPdf, truncateCell } from '@/lib/reports/pdf';
import {
  AppointmentReportRow,
  appointmentTotals,
  toAppointmentCsvRows,
  toAppointmentPdfRows,
} from '@/lib/reports/appointments';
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
    const doctorId = search.get('doctor_id');
    const status = search.get('status');

    if (!['csv', 'pdf'].includes(format)) return badRequest('format must be csv or pdf');

    const { data: clinic } = await supabase
      .from('clinics')
      .select('slug, timezone')
      .eq('id', clinicId)
      .single();
    const timezone = clinic?.timezone ?? 'Asia/Beirut';

    const now = new Date();
    let fromIso = startOfLocalDay(addDays(now, -29), timezone).toISOString();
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
      .from('appointments')
      .select('appointment_number, start_time, end_time, status, source, notes, patients(name, phone), doctors(name), services(name, name_ar)')
      .eq('clinic_id', clinicId)
      .gte('start_time', fromIso)
      .lt('start_time', toIso)
      .order('start_time', { ascending: true });

    if (doctorId) query = query.eq('doctor_id', doctorId);
    if (status) query = query.eq('status', status);
    if (limit !== null) query = query.limit(limit);

    const { data, error } = await query;
    if (error) return internalError('Failed to load appointments');

    const rows: AppointmentReportRow[] = (data ?? []).map((a) => ({
      appointment_number: a.appointment_number,
      start_time: a.start_time,
      end_time: a.end_time,
      status: a.status,
      source: a.source,
      notes: a.notes,
      patient_name: first(a.patients)?.name ?? null,
      patient_phone: first(a.patients)?.phone ?? null,
      doctor_name: first(a.doctors)?.name ?? null,
      service_name: first(a.services)?.name ?? null,
      service_name_ar: first(a.services)?.name_ar ?? null,
    }));

    const totals = appointmentTotals(rows);
    const slug = clinic?.slug ?? 'clinic';

    if (format === 'pdf') {
      const pdf = await buildReportPdf({
        title: 'Appointments Report',
        subtitle: `Total ${totals.total} | Completed ${totals.completed} | Cancelled ${totals.cancelled} | No-show ${totals.no_show}`,
        clinicName: clinic?.slug ?? 'Clinic',
        columns: [
          { header: 'Appt #', width: 90 },
          { header: 'Date', width: 80 },
          { header: 'Start', width: 50, align: 'right' },
          { header: 'End', width: 50, align: 'right' },
          { header: 'Patient', width: 120 },
          { header: 'Doctor', width: 110 },
          { header: 'Service', width: 100 },
          { header: 'Status', width: 70 },
        ],
        rows: toAppointmentPdfRows(rows).map((cells) => ({
          cells: cells.map((c, i) => (i === 4 || i === 6 ? truncateCell(c) : c)),
        })),
        generatedAt: now,
      });
      return pdfResponse(pdf, pdfFileName('appointments', slug));
    }

    const columns = Object.keys(toAppointmentCsvRows(rows)[0] ?? {}).map((key) => ({
      key,
      header: key,
      value: (row: Record<string, string>) => row[key],
    }));
    return csvResponse(columns, toAppointmentCsvRows(rows), csvFileName('appointments', slug));
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Appointments report failed:', error);
    return internalError();
  }
}
