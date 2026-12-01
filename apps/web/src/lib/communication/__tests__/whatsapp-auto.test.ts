import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  dispatchAndRecord: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
}));

vi.mock('../engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine')>();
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

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: vi.fn(() => ({
    from: vi.fn(() => {
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'lte', 'order', 'limit']) {
        chain[m] = vi.fn(() => chain);
      }
      chain.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(onFulfilled);
      return chain;
    }),
  })),
}));

import { notifyPatientOnAppointmentStatusChange } from '../status-notifications';
import {
  cancelPendingAppointmentReminders,
  scheduleAppointmentReminders,
} from '../schedule-reminders';
import { processPendingReminders } from '../process-reminders';
import { GET as GET_CRON } from '@/app/api/communication/reminders/cron/route';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const APPT_ID = '44000000-0000-4000-8000-000000000001';
const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const DOCTOR_ID = '64000000-0000-4000-8000-000000000001';
const SERVICE_ID = '74000000-0000-4000-8000-000000000001';

describe('Automatic WhatsApp booking confirmation & reminders with META_WHATSAPP env', () => {
  const originalToken = process.env.META_WHATSAPP_ACCESS_TOKEN;
  const originalPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.META_WHATSAPP_ACCESS_TOKEN = 'EAAG_ENV_TOKEN';
    process.env.META_WHATSAPP_PHONE_NUMBER_ID = '9876543210';
    process.env.CRON_SECRET = 'test-cron-secret-value';
    mocks.enforceQuota.mockResolvedValue({ limit: 1000, used: 1 });
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.dispatchAndRecord.mockResolvedValue({
      success: true,
      provider: 'meta',
      providerMessageId: 'wamid.env.1',
      attempts: [{ provider: 'meta', success: true }],
    });
  });

  afterEach(() => {
    if (originalToken === undefined) delete process.env.META_WHATSAPP_ACCESS_TOKEN;
    else process.env.META_WHATSAPP_ACCESS_TOKEN = originalToken;

    if (originalPhoneId === undefined) delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    else process.env.META_WHATSAPP_PHONE_NUMBER_ID = originalPhoneId;

    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;
  });

  it('triggers WhatsApp booking confirmation automatically from META_WHATSAPP env even without clinic whatsapp_config row', async () => {
    const inserted: Array<Record<string, unknown>> = [];
    const from = vi.fn((table: string) => {
      const ops: Array<{ op: string; args: unknown }> = [];
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'or', 'limit', 'insert']) {
        chain[m] = (...args: unknown[]) => {
          ops.push({ op: m, args });
          return chain;
        };
      }
      const resolveQuery = async () => {
        if (table === 'clinic_communication_settings') {
          return { data: { send_confirmation: true, send_status_sms: false, send_status_whatsapp: true }, error: null };
        }
        if (table === 'whatsapp_config') {
          return { data: null, error: null };
        }
        if (table === 'patients') {
          return {
            data: { id: PATIENT_ID, name: 'Maya Haddad', phone: '03 111 222', language: 'en' },
            error: null,
          };
        }
        if (table === 'doctors') return { data: { id: DOCTOR_ID, name: 'Dr. Sami Nassar' }, error: null };
        if (table === 'services') return { data: { id: SERVICE_ID, name: 'Dental Checkup' }, error: null };
        if (table === 'clinics') {
          return { data: { id: CLINIC_ID, name: 'Beirut Smile', phone: '+9611234567', timezone: 'Asia/Beirut' }, error: null };
        }
        if (table === 'notification_templates') return { data: [], error: null };
        if (table === 'notifications' && ops.some((o) => o.op === 'insert')) {
          const payload = (ops.find((o) => o.op === 'insert')!.args as Array<Record<string, unknown>>)[0]!;
          inserted.push(payload);
          return { data: { id: 'notif-wa-auto-1' }, error: null };
        }
        return { data: null, error: null };
      };
      chain.maybeSingle = resolveQuery;
      chain.single = resolveQuery;
      chain.then = (onFulfilled: (v: unknown) => unknown) => resolveQuery().then(onFulfilled);
      return chain;
    });

    const outcome = await notifyPatientOnAppointmentStatusChange({ from } as never, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-12-20T10:00:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });

    expect(outcome.sent).toBe(true);
    expect(outcome.whatsapp).toMatchObject({ sent: true, provider: 'meta', providerMessageId: 'wamid.env.1' });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ channel: 'whatsapp', clinic_id: CLINIC_ID, appointment_id: APPT_ID });
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: CLINIC_ID, channel: 'whatsapp' }),
      '+9613111222',
      'Appointment Confirmed',
      expect.stringContaining('Beirut Smile'),
    );
  });

  it('schedules and cancels automatic WhatsApp reminder jobs for appointments', async () => {
    const insertedJobs: Array<Record<string, unknown>> = [];
    const cancelledUpdates: Array<Record<string, unknown>> = [];

    const from = vi.fn((table: string) => {
      const ops: Array<{ op: string; args: unknown[] }> = [];
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'contains', 'insert', 'update']) {
        chain[m] = (...args: unknown[]) => {
          ops.push({ op: m, args });
          return chain;
        };
      }
      const resolveQuery = async () => {
        if (table === 'clinic_communication_settings' || table === 'whatsapp_config') {
          return { data: null, error: null };
        }
        if (table === 'jobs') {
          const insertOp = ops.find((o) => o.op === 'insert');
          if (insertOp) {
            const rows = insertOp.args[0] as Array<Record<string, unknown>>;
            insertedJobs.push(...rows);
            return { data: rows.map((_, i) => ({ id: `job-${i}` })), error: null };
          }
          const updateOp = ops.find((o) => o.op === 'update');
          if (updateOp) {
            cancelledUpdates.push(updateOp.args[0] as Record<string, unknown>);
            return { data: null, error: null };
          }
          return { data: [], error: null };
        }
        return { data: null, error: null };
      };
      chain.maybeSingle = resolveQuery;
      chain.then = (onFulfilled: (v: unknown) => unknown) => resolveQuery().then(onFulfilled);
      return chain;
    });

    const futureStart = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const res = await scheduleAppointmentReminders({ from } as never, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      patientId: PATIENT_ID,
      startTime: futureStart,
      status: 'confirmed',
    });

    expect(res.scheduled).toBe(4); // 2 lead times (1440, 120) x 2 default channels (email, whatsapp)
    expect(insertedJobs.some((j) => (j.payload as { channel?: string }).channel === 'whatsapp')).toBe(true);

    await cancelPendingAppointmentReminders({ from } as never, CLINIC_ID, APPT_ID, 'Rescheduled');
    expect(cancelledUpdates[0]).toMatchObject({ status: 'cancelled', error_message: 'Rescheduled' });
  });

  it('processes due WhatsApp reminder jobs with doctor_name hydration and multi-template tolerance', async () => {
    const jobUpdates: Array<Record<string, unknown>> = [];

    const from = vi.fn((table: string) => {
      const ops: Array<{ op: string; args: unknown[] }> = [];
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'or', 'lte', 'order', 'limit', 'insert', 'update']) {
        chain[m] = (...args: unknown[]) => {
          ops.push({ op: m, args });
          return chain;
        };
      }
      const resolveQuery = async () => {
        if (table === 'jobs') {
          const updateOp = ops.find((o) => o.op === 'update');
          if (updateOp) {
            jobUpdates.push(updateOp.args[0] as Record<string, unknown>);
            return { data: null, error: null };
          }
          return {
            data: [
              {
                id: 'job-wa-1',
                clinic_id: CLINIC_ID,
                retry_count: 0,
                payload: {
                  appointment_id: APPT_ID,
                  patient_id: PATIENT_ID,
                  channel: 'whatsapp',
                  template_code: 'appointment_reminder',
                },
              },
            ],
            error: null,
          };
        }
        if (table === 'appointments') {
          return {
            data: {
              id: APPT_ID,
              start_time: '2026-12-20T10:00:00.000Z',
              status: 'confirmed',
              doctor_id: DOCTOR_ID,
              service_id: SERVICE_ID,
              appointment_number: 'APT-1001',
            },
            error: null,
          };
        }
        if (table === 'patients') {
          return {
            data: {
              id: PATIENT_ID,
              name: 'Karim Fares',
              phone: '70 444 555',
              language: 'en',
              communication_preferences: { whatsapp: true },
              consent_for_contact: true,
            },
            error: null,
          };
        }
        if (table === 'doctors') return { data: { id: DOCTOR_ID, name: 'Dr. Layla Khoury' }, error: null };
        if (table === 'services') return { data: { id: SERVICE_ID, name: 'Cardiology' }, error: null };
        if (table === 'clinics') {
          return { data: { id: CLINIC_ID, name: 'Cedars Heart Clinic', timezone: 'Asia/Beirut' }, error: null };
        }
        if (table === 'whatsapp_config') return { data: null, error: null };
        if (table === 'notification_templates') {
          // Both global and clinic templates present — must prefer clinic template without .single() crash
          return {
            data: [
              {
                id: 'tpl-global',
                clinic_id: null,
                code: 'appointment_reminder',
                subject: 'Global Reminder',
                body: 'Global: {{patient_name}} with {{doctor_name}}',
              },
              {
                id: 'tpl-clinic',
                clinic_id: CLINIC_ID,
                code: 'appointment_reminder',
                subject: 'Clinic Reminder',
                body: 'Reminder {{patient_name}}: {{clinic_name}} on {{appointment_date}} at {{appointment_time}} with {{doctor_name}}.',
              },
            ],
            error: null,
          };
        }
        if (table === 'notifications') {
          return { data: { id: 'notif-rem-1' }, error: null };
        }
        return { data: null, error: null };
      };
      chain.maybeSingle = resolveQuery;
      chain.single = resolveQuery;
      chain.then = (onFulfilled: (v: unknown) => unknown) => resolveQuery().then(onFulfilled);
      return chain;
    });

    const result = await processPendingReminders({ from } as never, { clinicId: CLINIC_ID });
    expect(result.processed).toBe(1);
    expect(result.failed).toBe(0);
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: CLINIC_ID, channel: 'whatsapp' }),
      '+96170444555',
      'Clinic Reminder',
      expect.stringContaining('Dr. Layla Khoury'),
    );
    expect(jobUpdates[0]).toMatchObject({ status: 'completed' });
    expect(mocks.trackUsage).toHaveBeenCalledWith(CLINIC_ID, 'whatsapp_messages');
  });

  it('rejects unauthorized cron requests and authorizes valid CRON_SECRET', async () => {
    const unauthReq = new NextRequest('http://localhost:3000/api/communication/reminders/cron');
    const unauthRes = await GET_CRON(unauthReq);
    expect(unauthRes.status).toBe(401);

    const authReq = new NextRequest('http://localhost:3000/api/communication/reminders/cron', {
      headers: { authorization: 'Bearer test-cron-secret-value' },
    });
    const authRes = await GET_CRON(authReq);
    expect(authRes.status).toBe(200);
  });
});
