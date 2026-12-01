import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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

import { TwilioSmsProvider, normalizePhoneNumber } from '@cos/communication';
import {
  buildStatusSmsMessage,
  notifyPatientOnAppointmentStatusChange,
  isNotifiableStatus,
  normalizeSmsDestination,
} from '../status-notifications';

const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const APPT_ID = '44000000-0000-4000-8000-000000000001';
const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const DOCTOR_ID = '64000000-0000-4000-8000-000000000001';
const SERVICE_ID = '74000000-0000-4000-8000-000000000001';

function createMockSupabase(overrides: {
  settings?: Record<string, unknown> | null;
  whatsappConfig?: Record<string, unknown> | null;
  patient?: Record<string, unknown> | null;
  doctor?: Record<string, unknown> | null;
  service?: Record<string, unknown> | null;
  clinic?: Record<string, unknown> | null;
  templates?: Array<Record<string, unknown>>;
} = {}) {
  const insertedNotifications: Array<Record<string, unknown>> = [];

  const from = vi.fn((table: string) => {
    const ops: Array<{ op: string; args: unknown }> = [];
    const chain: Record<string, unknown> = {};
    for (const op of ['select', 'eq', 'is', 'or', 'limit', 'insert']) {
      chain[op] = (...args: unknown[]) => {
        ops.push({ op, args });
        return chain;
      };
    }

    const resolveQuery = async () => {
      if (table === 'clinic_communication_settings') {
        return {
          data:
            'settings' in overrides
              ? overrides.settings
              : {
                  send_confirmation: true,
                  send_cancellation: true,
                  send_reschedule: true,
                  send_status_sms: true,
                  send_status_whatsapp: true,
                },
          error: null,
        };
      }
      if (table === 'whatsapp_config') {
        return {
          data: 'whatsappConfig' in overrides ? overrides.whatsappConfig : null,
          error: null,
        };
      }
      if (table === 'patients') {
        return {
          data:
            'patient' in overrides
              ? overrides.patient
              : { id: PATIENT_ID, name: 'Sara Ali', phone: '+966 50 123 4567', language: 'en' },
          error: null,
        };
      }
      if (table === 'doctors') {
        return {
          data: 'doctor' in overrides ? overrides.doctor : { id: DOCTOR_ID, name: 'Dr. Omar' },
          error: null,
        };
      }
      if (table === 'services') {
        return {
          data: 'service' in overrides ? overrides.service : { id: SERVICE_ID, name: 'Checkup', name_ar: 'فحص' },
          error: null,
        };
      }
      if (table === 'clinics') {
        return {
          data:
            'clinic' in overrides
              ? overrides.clinic
              : { id: CLINIC_ID, name: 'Al Noor Clinic', phone: '+966112345678', timezone: 'Asia/Riyadh' },
          error: null,
        };
      }
      if (table === 'notification_templates') {
        return { data: overrides.templates ?? [], error: null };
      }
      if (table === 'notifications' && ops.some((o) => o.op === 'insert')) {
        const payload = (ops.find((o) => o.op === 'insert')!.args as Array<Record<string, unknown>>)[0]!;
        insertedNotifications.push(payload);
        return { data: { id: `notif-${payload.channel ?? 'sms'}-${insertedNotifications.length}` }, error: null };
      }
      return { data: null, error: null };
    };

    chain.maybeSingle = resolveQuery;
    chain.single = resolveQuery;
    chain.then = (onFulfilled: (v: unknown) => unknown) => resolveQuery().then(onFulfilled);
    return chain;
  });

  return { client: { from } as never, insertedNotifications };
}

describe('TwilioSmsProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes phone numbers cleanly', () => {
    expect(normalizePhoneNumber(' +966 (50) 123-4567 ')).toBe('+966501234567');
    expect(normalizePhoneNumber('050 123 4567')).toBe('0501234567');
  });

  it('sends authenticated Twilio REST request and extracts sid', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sid: 'SM1234567890' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = new TwilioSmsProvider({
      accountSid: 'AC123',
      authToken: 'secret-token',
      fromNumber: '+15550001111',
    });

    const result = await provider.send({
      to: '+966 50 123 4567',
      body: 'Appointment confirmed',
    });

    expect(result).toEqual({
      success: true,
      provider: 'twilio',
      providerMessageId: 'SM1234567890',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from('AC123:secret-token').toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        }),
      }),
    );

    const bodyParams = new URLSearchParams((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(bodyParams.get('To')).toBe('+966501234567');
    expect(bodyParams.get('From')).toBe('+15550001111');
    expect(bodyParams.get('Body')).toBe('Appointment confirmed');
  });

  it('extracts structured error message when Twilio returns an API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => JSON.stringify({ code: 21211, message: 'Invalid To Phone Number' }),
      }),
    );

    const provider = new TwilioSmsProvider({
      accountSid: 'AC123',
      authToken: 'secret-token',
      fromNumber: '+15550001111',
    });

    const result = await provider.send({ to: '+123', body: 'Hello' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('Invalid To Phone Number');
  });
});

describe('status-notifications SMS service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enforceQuota.mockResolvedValue({ limit: 1000, used: 1 });
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.dispatchAndRecord.mockResolvedValue({
      success: true,
      provider: 'twilio',
      providerMessageId: 'SM_TEST_1',
      attempts: [{ provider: 'twilio', success: true }],
    });
  });

  it('recognizes notifiable appointment statuses', () => {
    expect(isNotifiableStatus('confirmed')).toBe(true);
    expect(isNotifiableStatus('checked_in')).toBe(true);
    expect(isNotifiableStatus('cancelled')).toBe(true);
    expect(isNotifiableStatus('draft')).toBe(false);
    expect(isNotifiableStatus('pending')).toBe(false);
  });

  it('builds localized EN and AR status SMS messages', () => {
    const en = buildStatusSmsMessage('confirmed', 'en', {
      patient_name: 'Sara',
      clinic_name: 'Al Noor',
      doctor_name: 'Omar',
      appointment_date: '2026-09-20',
      appointment_time: '14:30',
      clinic_phone: '+966112345678',
    });
    expect(en.body).toContain('Sara');
    expect(en.body).toContain('confirmed');
    expect(en.body).toContain('2026-09-20');

    const ar = buildStatusSmsMessage('cancelled', 'ar', {
      patient_name: 'سارة',
      clinic_name: 'عيادة النور',
      appointment_date: '2026-09-20',
      appointment_time: '14:30',
      clinic_phone: '+966112345678',
    });
    expect(ar.body).toContain('سارة');
    expect(ar.body).toContain('إلغاء');
  });

  it('records and dispatches SMS via Twilio channel when appointment status changes', async () => {
    const { client, insertedNotifications } = createMockSupabase();

    const outcome = await notifyPatientOnAppointmentStatusChange(client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
      appointmentNumber: 'APT-2026-000010',
    });

    expect(outcome).toMatchObject({
      sent: true,
      skipped: false,
      provider: 'twilio',
      providerMessageId: 'SM_TEST_1',
      notificationId: 'notif-sms-1',
    });
    expect(insertedNotifications[0]).toMatchObject({
      clinic_id: CLINIC_ID,
      appointment_id: APPT_ID,
      channel: 'sms',
      status: 'pending',
    });
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: CLINIC_ID, notificationId: 'notif-sms-1', channel: 'sms' }),
      '+966501234567',
      'Appointment Confirmed',
      expect.stringContaining('14:30'),
    );
    expect(mocks.trackUsage).toHaveBeenCalledWith(CLINIC_ID, 'sms_messages');
  });

  it('automatically dispatches WhatsApp notification alongside SMS when clinic WhatsApp Business is active', async () => {
    mocks.dispatchAndRecord
      .mockResolvedValueOnce({
        success: true,
        provider: 'twilio',
        providerMessageId: 'SM_1',
        attempts: [{ provider: 'twilio', success: true }],
      })
      .mockResolvedValueOnce({
        success: true,
        provider: 'meta',
        providerMessageId: 'wamid.123',
        attempts: [{ provider: 'meta', success: true }],
      });

    const { client, insertedNotifications } = createMockSupabase({
      whatsappConfig: {
        is_active: true,
        auto_notify_whatsapp: true,
        whatsapp_number: '+9613123456',
        phone_number_id: '100200300',
        api_key: 'wa_token_secret',
      },
      patient: {
        id: PATIENT_ID,
        name: 'Lina Haddad',
        phone: '03 654 321',
        language: 'ar',
        communication_preferences: { sms: true, whatsapp: true, email: true },
        consent_for_contact: true,
      },
    });

    const outcome = await notifyPatientOnAppointmentStatusChange(client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'confirmed',
      toStatus: 'checked_in',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });

    expect(outcome.sent).toBe(true);
    expect(outcome.whatsapp).toMatchObject({
      sent: true,
      skipped: false,
      provider: 'meta',
      providerMessageId: 'wamid.123',
    });
    expect(insertedNotifications).toHaveLength(2);
    expect(insertedNotifications.map((n) => n.channel)).toEqual(['sms', 'whatsapp']);
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: CLINIC_ID, channel: 'whatsapp' }),
      '+9613654321',
      'تم تسجيل الحضور',
      expect.stringContaining('Lina Haddad'),
    );
    expect(mocks.trackUsage).toHaveBeenCalledWith(CLINIC_ID, 'sms_messages');
    expect(mocks.trackUsage).toHaveBeenCalledWith(CLINIC_ID, 'whatsapp_messages');
  });

  it('respects patient WhatsApp opt-out and sends WhatsApp even when SMS status alerts are off', async () => {
    mocks.dispatchAndRecord.mockResolvedValueOnce({
      success: true,
      provider: 'meta',
      providerMessageId: 'wamid.only',
      attempts: [{ provider: 'meta', success: true }],
    });

    const waOnly = createMockSupabase({
      settings: {
        send_confirmation: true,
        send_cancellation: true,
        send_reschedule: true,
        send_status_sms: false,
        send_status_whatsapp: true,
      },
      whatsappConfig: {
        is_active: true,
        auto_notify_whatsapp: true,
        whatsapp_number: '+9613123456',
      },
      patient: {
        id: PATIENT_ID,
        name: 'Rami',
        phone: '+96170112233',
        language: 'en',
        communication_preferences: { sms: true, whatsapp: true },
        consent_for_contact: true,
      },
    });

    const waOnlyOutcome = await notifyPatientOnAppointmentStatusChange(waOnly.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });

    expect(waOnlyOutcome).toMatchObject({
      sent: true,
      skipped: false,
      provider: 'meta',
      whatsapp: expect.objectContaining({ sent: true, providerMessageId: 'wamid.only' }),
    });

    vi.clearAllMocks();
    mocks.dispatchAndRecord.mockResolvedValue({
      success: true,
      provider: 'twilio',
      providerMessageId: 'SM_ONLY',
      attempts: [{ provider: 'twilio', success: true }],
    });

    const waOptedOut = createMockSupabase({
      whatsappConfig: {
        is_active: true,
        auto_notify_whatsapp: true,
        whatsapp_number: '+9613123456',
      },
      patient: {
        id: PATIENT_ID,
        name: 'Rami',
        phone: '+96170112233',
        language: 'en',
        communication_preferences: { sms: true, whatsapp: false },
      },
    });

    const optedOutOutcome = await notifyPatientOnAppointmentStatusChange(waOptedOut.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });

    expect(optedOutOutcome.sent).toBe(true);
    expect(optedOutOutcome.whatsapp).toEqual({
      sent: false,
      skipped: true,
      reason: 'patient_whatsapp_opted_out',
    });
  });

  it('skips when clinic disables send_status_sms or status-specific toggle or patient lacks phone', async () => {
    const disabledAll = createMockSupabase({
      settings: { send_status_sms: false, send_confirmation: true },
    });
    const res1 = await notifyPatientOnAppointmentStatusChange(disabledAll.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });
    expect(res1).toMatchObject({ sent: false, skipped: true, reason: 'disabled_by_clinic_settings' });

    const missingPhone = createMockSupabase({
      patient: { id: PATIENT_ID, name: 'Sara', phone: null, language: 'en' },
    });
    const res2 = await notifyPatientOnAppointmentStatusChange(missingPhone.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'confirmed',
      toStatus: 'checked_in',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });
    expect(res2).toMatchObject({ sent: false, skipped: true, reason: 'missing_phone' });
    expect(mocks.dispatchAndRecord).not.toHaveBeenCalled();
  });

  it('normalizes Lebanese local phone numbers to E.164 for Twilio and honors patient opt-out/consent', async () => {
    expect(normalizeSmsDestination('03 123 456')).toBe('+9613123456');
    expect(normalizeSmsDestination('70 987 654')).toBe('+96170987654');
    expect(normalizeSmsDestination('00961 76 111 222')).toBe('+96176111222');

    const localLebanese = createMockSupabase({
      patient: {
        id: PATIENT_ID,
        name: 'Karim',
        phone: '03 555 777',
        language: 'en',
        communication_preferences: { sms: true, email: true, whatsapp: true },
        consent_for_contact: true,
      },
    });
    const resSent = await notifyPatientOnAppointmentStatusChange(localLebanese.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'confirmed',
      toStatus: 'waiting',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });
    expect(resSent.sent).toBe(true);
    expect(mocks.dispatchAndRecord).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: CLINIC_ID, channel: 'sms' }),
      '+9613555777',
      'In Waiting Queue',
      expect.any(String),
    );

    vi.clearAllMocks();
    const optedOut = createMockSupabase({
      patient: {
        id: PATIENT_ID,
        name: 'Karim',
        phone: '+9613555777',
        language: 'en',
        communication_preferences: { sms: false, email: true, whatsapp: true },
      },
    });
    const resOptOut = await notifyPatientOnAppointmentStatusChange(optedOut.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });
    expect(resOptOut).toMatchObject({ sent: false, skipped: true, reason: 'patient_sms_opted_out' });

    const consentRevoked = createMockSupabase({
      patient: {
        id: PATIENT_ID,
        name: 'Karim',
        phone: '+9613555777',
        language: 'en',
        consent_for_contact: false,
      },
    });
    const resConsent = await notifyPatientOnAppointmentStatusChange(consentRevoked.client, {
      clinicId: CLINIC_ID,
      appointmentId: APPT_ID,
      fromStatus: 'pending',
      toStatus: 'confirmed',
      startTime: '2026-09-20T11:30:00.000Z',
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      serviceId: SERVICE_ID,
    });
    expect(resConsent).toMatchObject({ sent: false, skipped: true, reason: 'consent_revoked' });
    expect(mocks.dispatchAndRecord).not.toHaveBeenCalled();
  });
});
