/**
 * Patients report: pure mappers from patient rows to CSV/PDF rows.
 */

export interface PatientReportRow {
  patient_number: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  gender: string | null;
  birth_date: string | null;
  created_at: string | null;
  total_appointments: number;
  last_visit: string | null;
  medical_notes: string | null;
}

export const PATIENT_REPORT_HEADERS = [
  'Patient #',
  'Name',
  'Phone',
  'Email',
  'Gender',
  'Birth Date',
  'Registered',
  'Total Appointments',
  'Last Visit',
  'Medical Notes',
] as const;

export interface PatientReportTotals {
  total: number;
  male: number;
  female: number;
  with_phone: number;
}

export function patientTotals(rows: PatientReportRow[]): PatientReportTotals {
  const totals: PatientReportTotals = { total: rows.length, male: 0, female: 0, with_phone: 0 };
  for (const row of rows) {
    if (row.gender === 'male') totals.male += 1;
    else if (row.gender === 'female') totals.female += 1;
    if (row.phone) totals.with_phone += 1;
  }
  return totals;
}

export function toPatientCsvRows(rows: PatientReportRow[]): Array<Record<string, string>> {
  return rows.map((row) => ({
    'Patient #': row.patient_number ?? '',
    Name: row.name ?? '',
    Phone: row.phone ?? '',
    Email: row.email ?? '',
    Gender: row.gender ?? '',
    'Birth Date': row.birth_date ?? '',
    Registered: row.created_at?.slice(0, 10) ?? '',
    'Total Appointments': String(row.total_appointments),
    'Last Visit': row.last_visit ?? '',
    'Medical Notes': row.medical_notes ?? '',
  }));
}

export function toPatientPdfRows(rows: PatientReportRow[]): string[][] {
  return rows.map((row) => [
    row.patient_number ?? '',
    row.name ?? '',
    row.phone ?? '',
    row.email ?? '',
    row.gender ?? '',
    row.created_at?.slice(0, 10) ?? '',
    String(row.total_appointments),
    row.last_visit ?? '',
  ]);
}
