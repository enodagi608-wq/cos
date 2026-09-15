import { describe, it, expect } from 'vitest';
import { buildTemplateVariables } from '../engine';

const APPT = '2026-08-10T10:30:00.000Z';

describe('buildTemplateVariables', () => {
  it('maps patient, doctor, service, clinic fields', () => {
    const vars = buildTemplateVariables({
      patient: { name: 'Ahmed Ali', phone: '+971500000000', email: 'a@b.c' },
      doctor: { name: 'Dr. Sara' },
      service: { name: 'Consultation', name_ar: 'استشارة' },
      clinic: { name: 'Al Noor Clinic', phone: '+9714000000' },
      appointment: { start_time: APPT },
    });
    expect(vars.patient_name).toBe('Ahmed Ali');
    expect(vars.patient_phone).toBe('+971500000000');
    expect(vars.patient_email).toBe('a@b.c');
    expect(vars.doctor_name).toBe('Dr. Sara');
    expect(vars.service_name).toBe('Consultation');
    expect(vars.clinic_name).toBe('Al Noor Clinic');
    expect(vars.clinic_phone).toBe('+9714000000');
  });

  it('renders appointment date and time in clinic timezone', () => {
    const vars = buildTemplateVariables({
      appointment: { start_time: APPT },
      clinicTimezone: 'Asia/Dubai',
    });
    // 10:30 UTC = 14:30 Dubai (UTC+4)
    expect(vars.appointment_date).toBe('2026-08-10');
    expect(vars.appointment_time).toBe('14:30');
  });

  it('falls back to UTC when timezone invalid', () => {
    const vars = buildTemplateVariables({
      appointment: { start_time: APPT },
      clinicTimezone: 'Invalid/Zone',
    });
    expect(vars.appointment_date).toBe('2026-08-10');
    expect(vars.appointment_time).toBe('10:30');
  });

  it('skips missing entities gracefully', () => {
    const vars = buildTemplateVariables({});
    expect(vars).toEqual({});
    expect(vars.patient_name).toBeUndefined();
  });
});
