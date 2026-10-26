export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { csvResponse } from '@/lib/reports/http';
import { csvFileName } from '@/lib/reports/csv';
import { PatientReportRow, toPatientCsvRows } from '@/lib/reports/patients';
import { startOfLocalDay, endOfLocalDay, addDays } from '@/lib/reports/dates';

export async function GET(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!can(role).view('report')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to reports' }, { status: 403 });
    }

    const search = request.nextUrl.searchParams;
    const from = search.get('from');
    const to = search.get('to');
    const gender = search.get('gender');

    const { data: clinic } = await supabase
      .from('clinics')
      .select('slug, timezone')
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
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 2000) : 2000;

    let query = supabase
      .from('patients')
      .select('id, patient_number, name, phone, email, gender, birth_date, created_at, medical_notes')
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .gte('created_at', fromIso)
      .lt('created_at', toIso)
      .order('created_at', { ascending: true });

    if (gender) query = query.eq('gender', gender);
    query = query.limit(limit);

    const { data, error } = await query;
    if (error) return internalError('Failed to load patients');

    const patientIds = (data ?? []).map((p) => p.id);
    const appointmentCounts = new Map<string, number>();
    const lastVisits = new Map<string, string>();

    const chunks: string[][] = [];
    for (let i = 0; i < patientIds.length; i += 400) {
      chunks.push(patientIds.slice(i, i + 400));
    }

    for (const chunk of chunks) {
      const [counts, visits] = await Promise.all([
        supabase
          .from('appointments')
          .select('patient_id')
          .in('patient_id', chunk)
          .eq('status', 'completed'),
        supabase
          .from('appointments')
          .select('patient_id, start_time')
          .in('patient_id', chunk)
          .eq('status', 'completed')
          .order('start_time', { ascending: false }),
      ]);

      for (const row of counts.data ?? []) {
        appointmentCounts.set(row.patient_id, (appointmentCounts.get(row.patient_id) ?? 0) + 1);
      }
      for (const row of visits.data ?? []) {
        if (!lastVisits.has(row.patient_id)) lastVisits.set(row.patient_id, row.start_time);
      }
    }

    const rows: PatientReportRow[] = (data ?? []).map((p) => ({
      patient_number: p.patient_number,
      name: p.name,
      phone: p.phone,
      email: p.email,
      gender: p.gender,
      birth_date: p.birth_date,
      created_at: p.created_at,
      total_appointments: appointmentCounts.get(p.id) ?? 0,
      last_visit: lastVisits.get(p.id) ?? null,
      medical_notes: p.medical_notes,
    }));

    const slug = clinic?.slug ?? 'clinic';
    const csvRows = toPatientCsvRows(rows);
    const columns = Object.keys(csvRows[0] ?? {}).map((key) => ({
      key,
      header: key,
      value: (row: Record<string, string>) => row[key],
    }));

    return csvResponse(columns, csvRows, csvFileName('patients', slug));
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Patients report failed:', error);
    return internalError();
  }
}
