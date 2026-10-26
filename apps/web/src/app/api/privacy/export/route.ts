import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hasRecentAuthentication, parseBody, requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError, tooManyRequests, unauthorized } from '@/lib/api/errors';
import { assertJsonRequest, assertSameOrigin } from '@/lib/api/security';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

const ROW_LIMIT = 1_000;
const REDACTED_KEY = /(?:auth_uid|identity_hash|confirmation_token|access_token|refresh_token|password|secret|credential|private_key|api_key|webhook_secret|file_url|pdf_url|stripe_customer_id|stripe_subscription_id|stripe_invoice_id|provider_customer_id|provider_subscription_id|provider_invoice_id|provider_payment_id)/i;
const DIRECT_CLINIC_TABLES = [
  'clinic_users', 'doctors', 'services', 'service_categories', 'working_hours', 'holidays',
  'patients', 'patient_tags', 'medical_records', 'attachments', 'appointments', 'waitlist',
  'appointment_sequences', 'reviews', 'subscriptions', 'invoices', 'credit_notes', 'usage_counters',
  'support_access_requests', 'support_access_grants', 'support_access_audit_events',
  'clinic_deletion_requests', 'clinic_deletion_events',
] as const;

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !REDACTED_KEY.test(key))
      .map(([key, nested]) => [key, sanitize(nested)]),
  );
}

async function fetchRelated(
  supabase: Awaited<ReturnType<typeof requireClinicAccess>>['supabase'],
  table: string,
  column: string,
  ids: string[],
) {
  if (ids.length === 0) return { rows: [] as Record<string, unknown>[], truncated: false, error: null as string | null };
  const rows: Record<string, unknown>[] = [];
  let truncated = false;
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await supabase.from(table).select('*').in(column, ids.slice(offset, offset + 100)).limit(ROW_LIMIT + 1);
    if (error) return { rows, truncated, error: 'query_failed' };
    const result = (data ?? []) as Record<string, unknown>[];
    if (result.length > ROW_LIMIT) truncated = true;
    rows.push(...result.slice(0, ROW_LIMIT));
    if (rows.length >= ROW_LIMIT) {
      if (offset + 100 < ids.length || result.length > ROW_LIMIT) truncated = true;
      return { rows: rows.slice(0, ROW_LIMIT), truncated, error: null };
    }
  }
  return { rows, truncated, error: null as string | null };
}

export async function POST(request: NextRequest) {
  try {
    assertJsonRequest(request);
    assertSameOrigin(request);
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (role !== 'owner') return forbidden('Clinic owner access required');
    if (!(await hasRecentAuthentication(supabase))) return unauthorized('Sign in again before creating a clinic data export');

    const body = await parseBody<{ format?: unknown }>(request);
    const format = body.format === undefined ? 'json' : body.format;
    if (format !== 'json' && format !== 'csv') return badRequest('Export format must be json or csv');

    const { data: allowed, error: limitError } = await supabase.rpc('consume_privacy_operation_rate_limit', {
      p_operation: 'clinic_export',
    });
    if (limitError) return internalError('Export rate limit could not be checked');
    if (!allowed) return tooManyRequests('Export limit reached. Try again after 24 hours.');

    const [clinicResult, ...tableResults] = await Promise.all([
      supabase.from('clinics')
        .select('id, name, slug, email, phone, country, city, address, timezone, currency, language, status, slot_interval_minutes, cancellation_window_minutes, created_at, updated_at, is_published, languages')
        .eq('id', clinicId)
        .maybeSingle(),
      ...DIRECT_CLINIC_TABLES.map(async (table) => ({
        table,
        result: await supabase.from(table).select('*').eq('clinic_id', clinicId).limit(ROW_LIMIT + 1),
      })),
    ]);

    const errors: string[] = [];
    const included: Record<string, { rows: Record<string, unknown>[]; count: number; truncated: boolean }> = {};
    if (clinicResult.error || !clinicResult.data) errors.push('clinic_profile:query_failed');
    else included.clinics = { rows: [clinicResult.data as Record<string, unknown>], count: 1, truncated: false };

    for (const { table, result } of tableResults) {
      if (result.error) {
        errors.push(`${table}:query_failed`);
        continue;
      }
      const rows = (result.data ?? []) as Record<string, unknown>[];
      included[table] = {
        rows: rows.slice(0, ROW_LIMIT).map((row) => sanitize(row) as Record<string, unknown>),
        count: Math.min(rows.length, ROW_LIMIT),
        truncated: rows.length > ROW_LIMIT,
      };
    }

    const patients = included.patients?.rows ?? [];
    const patientIds = patients.map((row) => String(row.id)).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    const doctorIds = (included.doctors?.rows ?? []).map((row) => String(row.id)).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    const appointmentIds = (included.appointments?.rows ?? []).map((row) => String(row.id));
    const [profileResult, patientTagLinks, deletionRightsRequests, appointmentStatusHistory,
      appointmentRescheduleHistory, doctorHours, doctorBreaks, doctorHolidays, doctorServices] = await Promise.all([
      fetchRelated(supabase, 'patient_profiles', 'patient_id', patientIds),
      fetchRelated(supabase, 'patient_patient_tags', 'patient_id', patientIds),
      fetchRelated(supabase, 'data_deletion_requests', 'patient_id', patientIds),
      fetchRelated(supabase, 'appointment_status_history', 'appointment_id', appointmentIds),
      fetchRelated(supabase, 'appointment_reschedule_history', 'appointment_id', appointmentIds),
      fetchRelated(supabase, 'doctor_working_hours', 'doctor_id', doctorIds),
      fetchRelated(supabase, 'doctor_breaks', 'doctor_id', doctorIds),
      fetchRelated(supabase, 'doctor_holidays', 'doctor_id', doctorIds),
      fetchRelated(supabase, 'doctor_services', 'doctor_id', doctorIds),
    ]);

    for (const [name, result] of [
      ['patient_profiles', profileResult],
      ['patient_patient_tags', patientTagLinks],
      ['data_deletion_requests', deletionRightsRequests],
      ['appointment_status_history', appointmentStatusHistory],
      ['appointment_reschedule_history', appointmentRescheduleHistory],
      ['doctor_working_hours', doctorHours],
      ['doctor_breaks', doctorBreaks],
      ['doctor_holidays', doctorHolidays],
      ['doctor_services', doctorServices],
    ] as const) {
      if (result.error) errors.push(`${name}:query_failed`);
      else included[name] = { rows: result.rows.map((row) => sanitize(row) as Record<string, unknown>), count: result.rows.length, truncated: result.truncated };
    }

    const generatedAt = new Date().toISOString();
    const manifest = {
      schema_version: 1,
      export_id: randomUUID(),
      clinic_id: clinicId,
      generated_at: generatedAt,
      format,
      complete: false,
      completeness_note: 'Partial export: unsupported data sources are excluded even when included table queries succeed.',
      consistency: 'Sequential user-session queries; not a transactionally consistent snapshot.',
      included: Object.fromEntries(Object.entries(included).map(([name, table]) => [name, { row_count: table.count, truncated: table.truncated }])),
      errors,
      exclusions: [
        { category: 'uploaded_file_bytes', reason: 'Attachment metadata is included, but private Storage object bytes are not bundled.' },
        { category: 'attachment_paths_and_download_links', reason: 'Storage paths and links are excluded; obtain original files through clinic-authorized document workflows.' },
        { category: 'authentication_credentials_and_provider_secrets', reason: 'Credentials, tokens, hashes, and provider account identifiers are excluded.' },
        { category: 'messages_notifications_and_communication_payloads', reason: 'Message bodies, notification payloads, communication provider configuration, and delivery logs are not included in this export version.' },
        { category: 'application_audit_and_operational_logs', reason: 'Audit logs, support tickets, jobs, analytics, and platform telemetry are excluded.' },
        { category: 'database_backups_and_external_processors', reason: 'Backups and third-party processor data are outside this application export.' },
      ],
    };

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'clinic_data_export',
      entity_id: manifest.export_id,
      new_values: { format, table_names: Object.keys(included), errors: errors.length },
    });

    const filename = `cos-clinic-export-${clinicId}-${generatedAt.slice(0, 10)}`;
    if (format === 'json') {
      const document = { manifest, data: Object.fromEntries(Object.entries(included).map(([name, table]) => [name, table.rows])) };
      return new NextResponse(JSON.stringify(document), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}.json"`,
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const csvCell = (value: unknown) => `"${String(value).replaceAll('"', '""')}"`;
    const lines = ['category,id,payload', [csvCell('_manifest'), csvCell(manifest.export_id), csvCell(JSON.stringify(manifest))].join(',')];
    for (const [category, table] of Object.entries(included)) {
      for (const row of table.rows) lines.push([csvCell(category), csvCell(row.id ?? ''), csvCell(JSON.stringify(row))].join(','));
    }
    return new NextResponse(lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}.csv"`,
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
