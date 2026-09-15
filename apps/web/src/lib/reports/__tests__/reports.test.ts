import { describe, expect, it } from 'vitest';
import { appointmentTotals, toAppointmentCsvRows, toAppointmentPdfRows } from '../appointments';
import { revenueTotals, toRevenueCsvRows } from '../revenue';
import { patientTotals, toPatientCsvRows } from '../patients';

describe('appointment report', () => {
  const rows = [
    { appointment_number: 'A-1', start_time: '2026-08-02T08:00:00Z', end_time: '2026-08-02T08:30:00Z', status: 'completed', source: 'walk_in', notes: null, patient_name: 'Ali', patient_phone: '+9611', doctor_name: 'Dr A', service_name: 'Checkup', service_name_ar: null },
    { appointment_number: 'A-2', start_time: '2026-08-02T09:00:00Z', end_time: '2026-08-02T09:30:00Z', status: 'cancelled', source: 'online', notes: 'flu', patient_name: 'Nour', patient_phone: null, doctor_name: 'Dr B', service_name: 'X-Ray', service_name_ar: null },
    { appointment_number: 'A-3', start_time: '2026-08-02T10:00:00Z', end_time: '2026-08-02T10:30:00Z', status: 'no_show', source: 'walk_in', notes: null, patient_name: 'Sara', patient_phone: '+9612', doctor_name: 'Dr A', service_name: 'Checkup', service_name_ar: null },
    { appointment_number: 'A-4', start_time: '2026-08-02T11:00:00Z', end_time: '2026-08-02T11:30:00Z', status: 'completed', source: 'walk_in', notes: null, patient_name: 'Omar', patient_phone: '+9613', doctor_name: 'Dr B', service_name: 'Checkup', service_name_ar: null },
  ];

  it('totals count by status', () => {
    const totals = appointmentTotals(rows);
    expect(totals.total).toBe(4);
    expect(totals.completed).toBe(2);
    expect(totals.cancelled).toBe(1);
    expect(totals.no_show).toBe(1);
  });

  it('csv rows use plain column names with date and time split', () => {
    const csvRows = toAppointmentCsvRows(rows);
    expect(csvRows[0]).toMatchObject({
      Date: '2026-08-02',
      Start: '08:00',
      End: '08:30',
      Status: 'completed',
    });
    expect(Object.keys(csvRows[0] ?? {})).toContain('Appointment #');
  });

  it('pdf rows omit phone and notes but keep core columns', () => {
    const pdfRows = toAppointmentPdfRows(rows);
    expect(pdfRows[0]).toEqual(['A-1', '2026-08-02', '08:00', '08:30', 'Ali', 'Dr A', 'Checkup', 'completed', 'walk_in']);
  });
});

describe('revenue report', () => {
  const rows = [
    { invoice_number: 'INV-1', status: 'paid', currency: 'USD', amount: 100, subtotal: 90, tax_amount: 10, discount_amount: 0, created_at: '2026-08-01T10:00:00Z', paid_at: '2026-08-01T11:00:00Z', due_at: null, plan_name: 'Pro' },
    { invoice_number: 'INV-2', status: 'pending', currency: 'USD', amount: 50, subtotal: 45, tax_amount: 5, discount_amount: 0, created_at: '2026-08-02T10:00:00Z', paid_at: null, due_at: null, plan_name: 'Pro' },
    { invoice_number: 'INV-3', status: 'void', currency: 'USD', amount: 20, subtotal: 20, tax_amount: 0, discount_amount: 0, created_at: '2026-08-02T12:00:00Z', paid_at: null, due_at: null, plan_name: null },
  ];

  it('totals split paid/unpaid/void', () => {
    const totals = revenueTotals(rows);
    expect(totals.count).toBe(3);
    expect(totals.total).toBe(170);
    expect(totals.paid).toBe(100);
    expect(totals.unpaid).toBe(50);
    expect(totals.void).toBe(20);
    expect(totals.tax).toBe(15);
  });

  it('csv rows format money with two decimals', () => {
    const csvRows = toRevenueCsvRows(rows);
    expect(csvRows[0]).toMatchObject({
      Total: '100.00',
      Tax: '10.00',
      Status: 'paid',
      Currency: 'USD',
    });
  });
});

describe('patients report', () => {
  const rows = [
    { patient_number: 'P-1', name: 'Ali', phone: '+9611', email: null, gender: 'male', birth_date: null, created_at: '2026-07-01T10:00:00Z', total_appointments: 3, last_visit: '2026-08-01T10:00:00Z', medical_notes: null },
    { patient_number: 'P-2', name: 'Nour', phone: null, email: 'n@x.com', gender: 'female', birth_date: '1990-01-01', created_at: '2026-07-02T10:00:00Z', total_appointments: 1, last_visit: '2026-08-01T10:00:00Z', medical_notes: 'allergy' },
  ];

  it('totals count genders and phone coverage', () => {
    const totals = patientTotals(rows);
    expect(totals.total).toBe(2);
    expect(totals.male).toBe(1);
    expect(totals.female).toBe(1);
    expect(totals.with_phone).toBe(1);
  });

  it('csv rows include appointment count', () => {
    const csvRows = toPatientCsvRows(rows);
    expect(csvRows[0]).toMatchObject({
      'Patient #': 'P-1',
      'Total Appointments': '3',
      Registered: '2026-07-01',
    });
  });
});
