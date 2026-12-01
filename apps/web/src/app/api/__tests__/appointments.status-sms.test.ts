import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  from: vi.fn(),
  getServiceClient: vi.fn(),
  notifyWaitlistForCancellation: vi.fn(),
  notifyPatientOnAppointmentStatusChange: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/supabase/service', () => ({ getServiceClient: mocks.getServiceClient }));
vi.mock('@/lib/public/waitlist', () => ({ notifyWaitlistForCancellation: mocks.notifyWaitlistForCancellation }));
vi.mock('@/lib/communication/status-notifications', () => ({
  notifyPatientOnAppointmentStatusChange: mocks.notifyPatientOnAppointmentStatusChange,
}));
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { PUT } from '../appointments/[appointmentId]/route';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const APPT_ID = '44000000-0000-4000-8000-000000000001';
const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const DOCTOR_ID = '64000000-0000-4000-8000-000000000001';
const SERVICE_ID = '74000000-0000-4000-8000-000000000001';

function makeApptChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'update']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.single = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('PUT /api/appointments/[appointmentId] status SMS hook', () => {
  const existingAppt = {
    id: APPT_ID,
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    doctor_id: DOCTOR_ID,
    service_id: SERVICE_ID,
    appointment_number: 'APT-2026-000001',
    status: 'pending',
    start_time: '2026-09-20T10:00:00.000Z',
    end_time: '2026-09-20T10:30:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    const serviceClient = { from: vi.fn() };
    mocks.getServiceClient.mockReturnValue(serviceClient);
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from: mocks.from },
      clinicId: CLINIC_ID,
      role: 'receptionist',
    });
    mocks.notifyPatientOnAppointmentStatusChange.mockResolvedValue({ sent: true, skipped: false });
    mocks.notifyWaitlistForCancellation.mockResolvedValue(0);
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('triggers patient SMS alert when appointment status changes', async () => {
    const selectChain = makeApptChain({ data: existingAppt, error: null });
    const updateChain = makeApptChain({ data: { ...existingAppt, status: 'confirmed' }, error: null });
    let callCount = 0;
    mocks.from.mockImplementation(() => {
      callCount += 1;
      return callCount === 1 ? selectChain : updateChain;
    });

    const req = new NextRequest(`http://localhost/api/appointments/${APPT_ID}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'confirmed' }),
    });

    const res = await PUT(req, { params: Promise.resolve({ appointmentId: APPT_ID }) });
    expect(res.status).toBe(200);
    expect(mocks.notifyPatientOnAppointmentStatusChange).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        clinicId: CLINIC_ID,
        appointmentId: APPT_ID,
        fromStatus: 'pending',
        toStatus: 'confirmed',
        patientId: PATIENT_ID,
      }),
    );
  });

  it('does not block appointment update when SMS dispatch throws', async () => {
    const selectChain = makeApptChain({ data: existingAppt, error: null });
    const updateChain = makeApptChain({ data: { ...existingAppt, status: 'confirmed' }, error: null });
    let callCount = 0;
    mocks.from.mockImplementation(() => {
      callCount += 1;
      return callCount === 1 ? selectChain : updateChain;
    });
    mocks.notifyPatientOnAppointmentStatusChange.mockRejectedValue(new Error('Twilio network timeout'));

    const req = new NextRequest(`http://localhost/api/appointments/${APPT_ID}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'confirmed' }),
    });

    const res = await PUT(req, { params: Promise.resolve({ appointmentId: APPT_ID }) });
    expect(res.status).toBe(200);
  });

  it('triggers rescheduled SMS alert when appointment start_time changes', async () => {
    const confirmedAppt = { ...existingAppt, status: 'confirmed' };
    const newStart = '2026-09-21T14:00:00.000Z';
    const newEnd = '2026-09-21T14:30:00.000Z';
    const selectChain = makeApptChain({ data: confirmedAppt, error: null });
    const updateChain = makeApptChain({
      data: { ...confirmedAppt, start_time: newStart, end_time: newEnd },
      error: null,
    });
    let callCount = 0;
    mocks.from.mockImplementation(() => {
      callCount += 1;
      return callCount === 1 ? selectChain : updateChain;
    });

    const req = new NextRequest(`http://localhost/api/appointments/${APPT_ID}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ start_time: newStart, end_time: newEnd }),
    });

    const res = await PUT(req, { params: Promise.resolve({ appointmentId: APPT_ID }) });
    expect(res.status).toBe(200);
    expect(mocks.notifyPatientOnAppointmentStatusChange).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        clinicId: CLINIC_ID,
        appointmentId: APPT_ID,
        toStatus: 'rescheduled',
        startTime: newStart,
      }),
    );
  });
});
