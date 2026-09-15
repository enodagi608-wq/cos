/**
 * Appointment report: pure mappers from DB rows to CSV/PDF rows.
 */

export interface AppointmentReportRow {
  appointment_number: string | null;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  source: string | null;
  notes: string | null;
  patient_name: string | null;
  patient_phone: string | null;
  doctor_name: string | null;
  service_name: string | null;
  service_name_ar: string | null;
}

export const APPOINTMENT_REPORT_HEADERS = [
  'Appointment #',
  'Date',
  'Start',
  'End',
  'Patient',
  'Phone',
  'Doctor',
  'Service',
  'Status',
  'Source',
  'Notes',
] as const;

export interface AppointmentReportTotals {
  total: number;
  completed: number;
  cancelled: number;
  no_show: number;
  checked_in: number;
  scheduled: number;
}

export function appointmentTotals(rows: AppointmentReportRow[]): AppointmentReportTotals {
  const totals: AppointmentReportTotals = {
    total: rows.length,
    completed: 0,
    cancelled: 0,
    no_show: 0,
    checked_in: 0,
    scheduled: 0,
  };
  for (const row of rows) {
    const status = row.status ?? 'unknown';
    if (status in totals && status !== 'total') {
      totals[status as keyof AppointmentReportTotals] += 1;
    }
  }
  return totals;
}

export function toAppointmentCsvRows(rows: AppointmentReportRow[]): Array<Record<string, string>> {
  return rows.map((row) => ({
    'Appointment #': row.appointment_number ?? '',
    Date: row.start_time?.slice(0, 10) ?? '',
    Start: row.start_time?.slice(11, 16) ?? '',
    End: row.end_time?.slice(11, 16) ?? '',
    Patient: row.patient_name ?? '',
    Phone: row.patient_phone ?? '',
    Doctor: row.doctor_name ?? '',
    Service: row.service_name ?? '',
    Status: row.status ?? '',
    Source: row.source ?? '',
    Notes: row.notes ?? '',
  }));
}

export function toAppointmentPdfRows(rows: AppointmentReportRow[]): string[][] {
  return rows.map((row) => [
    row.appointment_number ?? '',
    row.start_time?.slice(0, 10) ?? '',
    row.start_time?.slice(11, 16) ?? '',
    row.end_time?.slice(11, 16) ?? '',
    row.patient_name ?? '',
    row.doctor_name ?? '',
    row.service_name ?? '',
    row.status ?? '',
    row.source ?? '',
  ]);
}
