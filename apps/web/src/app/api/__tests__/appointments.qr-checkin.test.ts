import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  getServiceClient: vi.fn(),
  notifyPatientOnAppointmentStatusChange: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/supabase/service', () => ({ getServiceClient: mocks.getServiceClient }));
vi.mock('@/lib/communication/status-notifications', () => ({
  notifyPatientOnAppointmentStatusChange: mocks.notifyPatientOnAppointmentStatusChange,
}));
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { POST } from '../appointments/qr-checkin/route';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const APPT_ID = '44000000-0000-4000-8000-000000000001';
const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const DOCTOR_ID = '64000000-0000-4000-8000-000000000001';
const SERVICE_ID = '74000000-0000-4000-8000-000000000001';
const USER_ID = '84000000-0000-4000-8000-000000000001';

function createQueryChain(terminal: 'maybeSingle' | 'single' | 'insert', result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'update']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  chain.single = vi.fn().mockResolvedValue(result);
  chain.insert = vi.fn().mockResolvedValue({ error: null });
  if (terminal === 'insert') {
    return chain;
  }
  return chain;
}

function makeRequest(body: unknown, ipSuffix = '10') {
  return new NextRequest('http://localhost/api/appointments/qr-checkin', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      host: 'localhost',
      'x-forwarded-for': `10.0.0.${ipSuffix}`,
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/appointments/qr-checkin', () => {
  const baseAppt = {
    id: APPT_ID,
    clinic_id: CLINIC_ID,
    patient_id: PATIENT_ID,
    doctor_id: DOCTOR_ID,
    service_id: SERVICE_ID,
    appointment_number: 'APT-2026-0001',
    confirmation_token: 'tok_checkin_123456',
    status: 'confirmed',
    start_time: '2026-11-29T10:00:00.000Z',
    end_time: '2026-11-29T10:30:00.000Z',
    doctors: { id: DOCTOR_ID, name: 'Dr. Karam', color: '#0E7A8B' },
    patients: { id: PATIENT_ID, name: 'Maya Haddad', phone: '+961 3 123 456', gender: 'female' },
    services: { id: SERVICE_ID, name: 'Consultation', name_ar: 'استشارة', duration_minutes: 30 },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServiceClient.mockReturnValue({ from: vi.fn() });
    mocks.notifyPatientOnAppointmentStatusChange.mockResolvedValue({ sent: true });
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from: mocks.from, rpc: mocks.rpc },
      clinicId: CLINIC_ID,
      role: 'manager',
      internalUserId: USER_ID,
    });
  });

  it('rejects unauthenticated requests', async () => {
    mocks.requireClinicAccess.mockRejectedValue(
      NextResponse.json({ code: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 }),
    );
    const res = await POST(makeRequest({ qr_payload: 'APT-2026-0001' }, '11'));
    expect(res.status).toBe(401);
  });

  it('forbids doctors from checking in via reception QR endpoint', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from: mocks.from, rpc: mocks.rpc },
      clinicId: CLINIC_ID,
      role: 'doctor',
      internalUserId: USER_ID,
    });
    const res = await POST(makeRequest({ qr_payload: 'APT-2026-0001' }, '12'));
    expect(res.status).toBe(403);
  });

  it('returns 404 when appointment belongs to another clinic or does not exist', async () => {
    const selectChain = createQueryChain('maybeSingle', { data: null, error: null });
    mocks.from.mockReturnValueOnce(selectChain);

    const res = await POST(
      makeRequest({ qr_payload: 'https://cos.nilelink.app/booking/confirmed?token=cross_tenant_token' }, '13'),
    );
    expect(res.status).toBe(404);
    expect(selectChain.eq).toHaveBeenCalledWith('clinic_id', CLINIC_ID);
  });

  it('checks in a confirmed appointment from a QR URL token and logs audit + SMS hook', async () => {
    const selectChain = createQueryChain('maybeSingle', { data: baseAppt, error: null });
    const updateChain = createQueryChain('single', {
      data: { ...baseAppt, status: 'checked_in', updated_at: '2026-11-29T09:55:00.000Z' },
      error: null,
    });
    const historyChain = createQueryChain('insert', {});

    mocks.from
      .mockReturnValueOnce(selectChain)
      .mockReturnValueOnce(updateChain)
      .mockReturnValueOnce(historyChain);

    const res = await POST(
      makeRequest({ qr_payload: 'https://cos.nilelink.app/booking/confirmed?token=tok_checkin_123456' }, '14'),
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.already_checked_in).toBe(false);
    expect(json.appointment.status).toBe('checked_in');
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        clinic_id: CLINIC_ID,
        entity_id: APPT_ID,
        new_values: expect.objectContaining({ status: 'checked_in', via: 'qr_scan', match_type: 'token' }),
      }),
    );
    expect(mocks.notifyPatientOnAppointmentStatusChange).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        clinicId: CLINIC_ID,
        appointmentId: APPT_ID,
        toStatus: 'checked_in',
      }),
    );
  });

  it('transitions pending -> confirmed -> checked_in when scanning a pending booking QR', async () => {
    const pendingAppt = { ...baseAppt, status: 'pending' };
    const selectChain = createQueryChain('maybeSingle', { data: pendingAppt, error: null });
    const confirmUpdateChain = createQueryChain('single', { data: null, error: null });
    const confirmHistoryChain = createQueryChain('insert', {});
    const checkinUpdateChain = createQueryChain('single', {
      data: { ...baseAppt, status: 'checked_in', updated_at: '2026-11-29T09:55:00.000Z' },
      error: null,
    });
    const checkinHistoryChain = createQueryChain('insert', {});

    mocks.from
      .mockReturnValueOnce(selectChain)
      .mockReturnValueOnce(confirmUpdateChain)
      .mockReturnValueOnce(confirmHistoryChain)
      .mockReturnValueOnce(checkinUpdateChain)
      .mockReturnValueOnce(checkinHistoryChain);

    const res = await POST(makeRequest({ qr_payload: 'APT-2026-0001' }, '15'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.already_checked_in).toBe(false);
    expect(json.appointment.status).toBe('checked_in');
    expect(confirmHistoryChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ from_status: 'pending', to_status: 'confirmed' }),
    );
    expect(checkinHistoryChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ from_status: 'confirmed', to_status: 'checked_in' }),
    );
  });

  it('uses reception patient directory RPC and supports idempotent repeat scans', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from: mocks.from, rpc: mocks.rpc },
      clinicId: CLINIC_ID,
      role: 'receptionist',
      internalUserId: USER_ID,
    });
    mocks.rpc.mockResolvedValue({
      data: { data: [{ id: PATIENT_ID, name: 'Maya Haddad', phone: '+961 3 123 456' }] },
      error: null,
    });

    const alreadyCheckedInAppt = { ...baseAppt, status: 'checked_in' };
    delete (alreadyCheckedInAppt as { patients?: unknown }).patients;
    const selectChain = createQueryChain('maybeSingle', { data: alreadyCheckedInAppt, error: null });
    mocks.from.mockReturnValueOnce(selectChain);

    const res = await POST(makeRequest({ qr_payload: 'APT-2026-0001' }, '16'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.already_checked_in).toBe(true);
    expect(json.appointment.patients).toEqual({ id: PATIENT_ID, name: 'Maya Haddad', phone: '+961 3 123 456' });
    expect(mocks.rpc).toHaveBeenCalledWith(
      'list_reception_patient_directory',
      expect.objectContaining({
        p_clinic_id: CLINIC_ID,
        p_patient_ids: [PATIENT_ID],
      }),
    );
  });

  it('rejects cancelled appointments with 409 conflict', async () => {
    const cancelledAppt = { ...baseAppt, status: 'cancelled' };
    const selectChain = createQueryChain('maybeSingle', { data: cancelledAppt, error: null });
    mocks.from.mockReturnValueOnce(selectChain);

    const res = await POST(makeRequest({ qr_payload: 'APT-2026-0001' }, '17'));
    expect(res.status).toBe(409);
  });
});
