import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  resolvePublicClinic: vi.fn(),
  resolveBookingEntities: vi.fn(),
  findOrCreatePatient: vi.fn(),
  dispatchAndRecord: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
  scheduleAppointmentReminders: vi.fn(),
}));

vi.mock('@/lib/public/booking', () => ({
  hashIp: vi.fn(() => 'hashed-ip-1'),
  resolvePublicClinic: mocks.resolvePublicClinic,
  resolveBookingEntities: mocks.resolveBookingEntities,
  findOrCreatePatient: mocks.findOrCreatePatient,
}));

vi.mock('@/lib/communication/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/communication/engine')>();
  return {
    ...actual,
    dispatchAndRecord: mocks.dispatchAndRecord,
  };
});

vi.mock('@/lib/billing/enforce', () => ({
  enforceQuota: mocks.enforceQuota,
  trackUsage: mocks.trackUsage,
  QuotaExceededError: class QuotaExceededError extends Error {},
}));

vi.mock('@/lib/communication/schedule-reminders', () => ({
  scheduleAppointmentReminders: mocks.scheduleAppointmentReminders,
}));

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: vi.fn(() => ({
    rpc: mocks.rpc,
    from: mocks.from,
  })),
}));

import { POST as POST_PUBLIC_BOOKING } from '../public/bookings/route';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const DOCTOR_ID = '64000000-0000-4000-8000-000000000001';
const SERVICE_ID = '74000000-0000-4000-8000-000000000001';
const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const APPT_ID = '44000000-0000-4000-8000-000000000001';
const IDEMPOTENCY_KEY = '11111111-1111-4111-8111-111111111111';

function buildValidPayload() {
  const start = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const dateStr = start.toISOString().slice(0, 10);
  return {
    clinic_slug: 'beirut-smile',
    doctor_id: DOCTOR_ID,
    service_id: SERVICE_ID,
    date: dateStr,
    start_time: start.toISOString(),
    patient: {
      first_name: 'Nadia',
      last_name: 'Karam',
      phone: '03 123 456',
      email: 'nadia@example.com',
      notes: '',
      consent_for_treatment: true,
      consent_for_data_processing: true,
    },
    idempotency_key: IDEMPOTENCY_KEY,
    source: 'online_booking' as const,
  };
}

describe('POST /api/public/bookings automatic WhatsApp confirmation', () => {
  const originalToken = process.env.META_WHATSAPP_ACCESS_TOKEN;
  const originalPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.META_WHATSAPP_ACCESS_TOKEN = 'EAAG_TEST_META_TOKEN';
    process.env.META_WHATSAPP_PHONE_NUMBER_ID = '1092837465';

    mocks.resolvePublicClinic.mockResolvedValue({ id: CLINIC_ID, slug: 'beirut-smile' });
    mocks.resolveBookingEntities.mockResolvedValue({
      doctor: { id: DOCTOR_ID, name: 'Dr. Sami Nassar' },
      service: { id: SERVICE_ID, name: 'Dental Checkup', duration_minutes: 30 },
    });
    mocks.findOrCreatePatient.mockResolvedValue({ id: PATIENT_ID });
    mocks.enforceQuota.mockResolvedValue({ limit: 1000, used: 1 });
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.scheduleAppointmentReminders.mockResolvedValue(undefined);
    mocks.dispatchAndRecord.mockResolvedValue({
      success: true,
      provider: 'meta',
      providerMessageId: 'wamid.booking.1',
      attempts: [{ provider: 'meta', success: true }],
    });
  });

  afterEach(() => {
    if (originalToken === undefined) delete process.env.META_WHATSAPP_ACCESS_TOKEN;
    else process.env.META_WHATSAPP_ACCESS_TOKEN = originalToken;

    if (originalPhoneId === undefined) delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    else process.env.META_WHATSAPP_PHONE_NUMBER_ID = originalPhoneId;
  });

  it('automatically sends WhatsApp confirmation with META_WHATSAPP credentials even when RPC creates pending booking', async () => {
    const startIso = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const endIso = new Date(Date.now() + 72.5 * 60 * 60 * 1000).toISOString();

    mocks.rpc.mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: {
          appointment_id: APPT_ID,
          appointment_number: 'APT-2026-0001',
          status: 'pending',
          start_time: startIso,
          end_time: endIso,
          confirmation_token: 'tok-abc-123',
          patient_id: PATIENT_ID,
          created: true,
        },
        error: null,
      }),
    });

    const insertedNotifications: Array<Record<string, unknown>> = [];

    mocks.from.mockImplementation((table: string) => {
      const ops: Array<{ op: string; args: unknown[] }> = [];
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'or', 'limit', 'insert']) {
        chain[m] = (...args: unknown[]) => {
          ops.push({ op: m, args });
          return chain;
        };
      }
      const resolveQuery = async () => {
        if (table === 'clinic_communication_settings') {
          return {
            data: { send_confirmation: true, send_status_sms: false, send_status_whatsapp: true },
            error: null,
          };
        }
        if (table === 'whatsapp_config') {
          // Even with no per-clinic whatsapp_config row, META_WHATSAPP_* env credentials trigger WhatsApp automatically
          return { data: null, error: null };
        }
        if (table === 'patients') {
          return {
            data: { id: PATIENT_ID, name: 'Nadia Karam', phone: '03 123 456', language: 'en' },
            error: null,
          };
        }
        if (table === 'doctors') return { data: { id: DOCTOR_ID, name: 'Dr. Sami Nassar' }, error: null };
        if (table === 'services') return { data: { id: SERVICE_ID, name: 'Dental Checkup' }, error: null };
        if (table === 'clinics') {
          return {
            data: { id: CLINIC_ID, name: 'Beirut Smile', phone: '+9611234567', timezone: 'Asia/Beirut' },
            error: null,
          };
        }
        if (table === 'notification_templates') return { data: [], error: null };
        if (table === 'notifications' && ops.some((o) => o.op === 'insert')) {
          const payload = ops.find((o) => o.op === 'insert')!.args[0] as Record<string, unknown>;
          insertedNotifications.push(payload);
          return { data: { id: 'notif-wa-booking-1' }, error: null };
        }
        return { data: null, error: null };
      };
      chain.maybeSingle = resolveQuery;
      chain.single = resolveQuery;
      chain.then = (onFulfilled: (v: unknown) => unknown) => resolveQuery().then(onFulfilled);
      return chain;
    });

    const req = new NextRequest('http://localhost:3000/api/public/bookings', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '127.0.0.21',
      },
      body: JSON.stringify(buildValidPayload()),
    });

    const res = await POST_PUBLIC_BOOKING(req);
    expect(res.status).toBe(201);

    const json = await res.json();
    expect(json.data).toMatchObject({
      created: true,
      appointment: {
        id: APPT_ID,
        appointment_number: 'APT-2026-0001',
        status: 'pending',
      },
    });

    // Automatic WhatsApp confirmation dispatched despite booking.status === 'pending'
    expect(insertedNotifications).toHaveLength(1);
    expect(insertedNotifications[0]).toMatchObject({
      clinic_id: CLINIC_ID,
      appointment_id: APPT_ID,
      channel: 'whatsapp',
    });
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        clinicId: CLINIC_ID,
        notificationId: 'notif-wa-booking-1',
        channel: 'whatsapp',
      }),
      '+9613123456',
      'Appointment Confirmed',
      expect.stringContaining('Beirut Smile'),
    );
    expect(mocks.scheduleAppointmentReminders).toHaveBeenCalledTimes(1);
  });

  it('does not resend WhatsApp confirmation on idempotent replay when created is false', async () => {
    const startIso = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const endIso = new Date(Date.now() + 72.5 * 60 * 60 * 1000).toISOString();

    mocks.rpc.mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: {
          appointment_id: APPT_ID,
          appointment_number: 'APT-2026-0001',
          status: 'pending',
          start_time: startIso,
          end_time: endIso,
          confirmation_token: 'tok-abc-123',
          patient_id: PATIENT_ID,
          created: false,
        },
        error: null,
      }),
    });

    mocks.from.mockImplementation(() => {
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'or', 'limit', 'insert']) {
        chain[m] = () => chain;
      }
      chain.maybeSingle = async () => ({ data: null, error: null });
      chain.single = async () => ({ data: null, error: null });
      chain.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(onFulfilled);
      return chain;
    });

    const req = new NextRequest('http://localhost:3000/api/public/bookings', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '127.0.0.22',
      },
      body: JSON.stringify(buildValidPayload()),
    });

    const res = await POST_PUBLIC_BOOKING(req);
    expect(res.status).toBe(201);
    expect(mocks.dispatchAndRecord).not.toHaveBeenCalled();
    expect(mocks.scheduleAppointmentReminders).not.toHaveBeenCalled();
  });
});
