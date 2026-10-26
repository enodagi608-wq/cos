import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/communication/engine', () => ({
  dispatchAndRecord: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@cos/communication', () => ({
  renderTemplate: vi.fn((body: string, vars: Record<string, string>) =>
    body.replace(/\{\{(\w+)\}\}/g, (_match: string, name: string) => vars[name] ?? ''),
  ),
}));

vi.mock('../booking', async importOriginal => {
  const actual = await importOriginal<typeof import('../booking')>();
  return {
    ...actual,
    resolvePublicClinic: vi.fn(),
    resolveBookingEntities: vi.fn(),
    findOrCreatePatient: vi.fn(),
  };
});

import { joinPublicWaitlist, notifyWaitlistForCancellation, hashIp } from '../waitlist';
import { resolvePublicClinic, resolveBookingEntities, findOrCreatePatient } from '../booking';
import { dispatchAndRecord } from '@/lib/communication/engine';
import { renderTemplate } from '@cos/communication';

const mockedResolveClinic = vi.mocked(resolvePublicClinic);
const mockedResolveEntities = vi.mocked(resolveBookingEntities);
const mockedFindOrCreate = vi.mocked(findOrCreatePatient);
const mockedDispatch = vi.mocked(dispatchAndRecord);

const UUID = '550e8400-e29b-41d4-a716-446655440000';
const UUID2 = '550e8400-e29b-41d4-a716-446655440001';
const UUID3 = '550e8400-e29b-41d4-a716-446655440002';

interface Op {
  op: string;
  args: unknown;
}

type RowHandler = (table: string, ops: Op[]) => Promise<{ data?: unknown; error?: unknown }>;

class Chain {
  private ops: Op[] = [];
  constructor(private handler: (ops: Op[]) => Promise<{ data?: unknown; error?: unknown }>) {}

  private method(name: string) {
    return (...args: unknown[]) => {
      this.ops.push({ op: name, args });
      return this;
    };
  }

  select = this.method('select');
  eq = this.method('eq');
  or = this.method('or');
  is = this.method('is');
  order = this.method('order');
  limit = this.method('limit');
  insert = this.method('insert');
  update = this.method('update');
  in = this.method('in');
  lte = this.method('lte');

  async maybeSingle() {
    return this.handler(this.ops);
  }

  async single() {
    return this.handler(this.ops);
  }

  then<T>(onFulfilled: (value: { data?: unknown; error?: unknown }) => T): Promise<T> {
    return this.handler(this.ops).then(onFulfilled);
  }
}

function makeClient(handler: RowHandler) {
  return {
    from: (table: string) => new Chain(ops => handler(table, ops)),
    rpc: async (name: string, args: Record<string, unknown>) => handler(`rpc:${name}`, [{ op: 'args', args }]),
  };
}

const WAITLIST_INPUT = {
  clinic_slug: 'hope-clinic',
  doctor_id: UUID2,
  service_id: UUID3,
  requested_date: '2026-08-10',
  patient: {
    first_name: 'Sara',
    last_name: 'Ali',
    phone: '+966501234567',
    email: 'sara@example.com',
    consent_for_treatment: true,
    consent_for_data_processing: true,
  },
  idempotency_key: UUID,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockedResolveClinic.mockResolvedValue({ id: UUID, slug: 'hope-clinic', name: 'Hope Clinic', timezone: 'Asia/Riyadh' });
  mockedResolveEntities.mockResolvedValue({
    doctor: { id: UUID2, name: 'Dr. Sara' },
    service: { id: UUID3, name: 'Checkup', price: 100, duration_minutes: 30, before_buffer: 0, after_buffer: 0, preparation_minutes: 0, cleaning_minutes: 0 },
  });
  mockedFindOrCreate.mockResolvedValue({ id: 'patient-1', created: true });
});

describe('joinPublicWaitlist', () => {
  it('creates a waitlist entry and reports created: true', async () => {
    let inserted: Record<string, unknown> | null = null;
    const handler: RowHandler = async (table, ops) => {
      if (table === 'waitlist' && ops.some(o => o.op === 'insert')) {
        const op = ops.find(o => o.op === 'insert')!;
        inserted = (op.args as Record<string, unknown>[])[0] as Record<string, unknown>;
        return { data: { id: 'wl-1', status: 'waiting' }, error: null };
      }
      if (table === 'waitlist' && ops.some(o => o.op === 'select')) return { data: null };
      return { data: null, error: null };
    };

    const result = await joinPublicWaitlist(makeClient(handler) as never, WAITLIST_INPUT);

    expect(result).toEqual({ id: 'wl-1', status: 'waiting', created: true });
    expect(inserted).toMatchObject({ clinic_id: UUID, doctor_id: UUID2, service_id: UUID3, patient_id: 'patient-1', priority: 'normal', status: 'waiting' });
  });

  it('is idempotent — returns existing waiting entry without inserting', async () => {
    let inserts = 0;
    const handler: RowHandler = async (table, ops) => {
      if (table === 'waitlist' && ops.some(o => o.op === 'insert')) inserts += 1;
      if (table === 'waitlist' && ops.some(o => o.op === 'select')) {
        return { data: { id: 'wl-existing', status: 'waiting' } };
      }
      return { data: null, error: null };
    };

    const result = await joinPublicWaitlist(makeClient(handler) as never, WAITLIST_INPUT);

    expect(result).toEqual({ id: 'wl-existing', status: 'waiting', created: false });
    expect(inserts).toBe(0);
  });

  it('throws CLINIC_NOT_FOUND for unpublished clinic', async () => {
    mockedResolveClinic.mockResolvedValueOnce(null);
    await expect(joinPublicWaitlist(makeClient(async () => ({ data: null })) as never, WAITLIST_INPUT)).rejects.toThrow('CLINIC_NOT_FOUND');
  });

  it('throws ENTITY_NOT_AVAILABLE when doctor/service unavailable', async () => {
    mockedResolveEntities.mockResolvedValueOnce(null);
    await expect(joinPublicWaitlist(makeClient(async () => ({ data: null })) as never, WAITLIST_INPUT)).rejects.toThrow('ENTITY_NOT_AVAILABLE');
  });
});

describe('notifyWaitlistForCancellation', () => {
  const appointment = {
    id: 'appt-1',
    clinic_id: UUID,
    doctor_id: UUID2,
    patient_id: 'patient-1',
    service_id: UUID3,
    start_time: '2026-08-10T09:00:00.000Z',
  };

  const PATIENT = {
    id: 'patient-1',
    name: 'Sara Ali',
    phone: '+966501234567',
    email: 'sara@example.com',
    communication_preferences: { email: true, sms: false, whatsapp: true },
  };

  const TEMPLATE = {
    id: 'tpl-1',
    subject: 'Slot available {{appointment_date}}',
    body: 'Hello {{patient_name}}, a slot opened on {{appointment_date}}',
    channel: 'email',
  };

  function handlerFor(data: Partial<Record<string, unknown>>): RowHandler {
    const pick = (key: string, fallback: unknown) => (key in data ? data[key] : fallback);
    return async (table, ops) => {
      const isSelect = ops.some(o => o.op === 'select');
      const isInsert = ops.some(o => o.op === 'insert');
      if (table === 'waitlist' && isSelect) return { data: pick('waitlistEntries', [appointment]) };
      if (table === 'patients' && isSelect && ops.some(o => o.op === 'in')) return { data: [PATIENT] };
      if (table === 'patients' && isSelect) return { data: { name: PATIENT.name } };
      if (table === 'notification_templates' && isSelect) return { data: pick('template', TEMPLATE) };
      if (table === 'clinic_communication_settings' && isSelect) return { data: pick('settings', { reminder_channels: ['email', 'whatsapp'] }) };
      if (table === 'notifications' && isInsert) return { data: { id: 'notif-1', channel: 'email' }, error: null };
      if (table === 'waitlist' && ops.some(o => o.op === 'update')) return { data: null, error: null };
      return { data: null, error: null };
    };
  }

  it('notifies waiting patients and marks entries as notified', async () => {
    const updates: unknown[] = [];
    const handler: RowHandler = async (table, ops) => {
      const base = handlerFor({})(table, ops);
      if (table === 'waitlist' && ops.some(o => o.op === 'update')) {
        updates.push(ops);
      }
      return base;
    };

    const notified = await notifyWaitlistForCancellation(makeClient(handler) as never, appointment);

    expect(notified).toBe(1);
    expect(mockedDispatch).toHaveBeenCalledTimes(1);
    expect(mockedDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ clinicId: UUID, notificationId: 'notif-1', channel: 'email' }),
      PATIENT.email,
      expect.stringContaining('2026-08-10'),
      expect.stringContaining('Sara Ali'),
    );
    expect(updates.length).toBe(1);
  });

  it('renders template variables through renderTemplate', async () => {
    await notifyWaitlistForCancellation(makeClient(handlerFor({})) as never, appointment);
    expect(renderTemplate).toHaveBeenCalled();
  });

  it('returns 0 when there are no matching waitlist entries', async () => {
    const notified = await notifyWaitlistForCancellation(makeClient(handlerFor({ waitlistEntries: [] })) as never, appointment);
    expect(notified).toBe(0);
    expect(mockedDispatch).not.toHaveBeenCalled();
  });

  it('returns 0 when no template is configured', async () => {
    const notified = await notifyWaitlistForCancellation(makeClient(handlerFor({ template: null })) as never, appointment);
    expect(notified).toBe(0);
    expect(mockedDispatch).not.toHaveBeenCalled();
  });

  it('falls back to an allowed channel when the patient opted out of email', async () => {
    const optedOut = {
      ...PATIENT,
      communication_preferences: { email: false, sms: false, whatsapp: true },
    };
    const handler: RowHandler = async (table, ops) => {
      const base = handlerFor({})(table, ops);
      if (table === 'patients' && ops.some(o => o.op === 'in')) return { data: [optedOut] };
      if (table === 'notifications' && ops.some(o => o.op === 'insert')) {
        return { data: { id: 'notif-2', channel: 'whatsapp' }, error: null };
      }
      return base;
    };

    const notified = await notifyWaitlistForCancellation(makeClient(handler) as never, appointment);

    expect(notified).toBe(1);
    expect(mockedDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'whatsapp' }),
      optedOut.phone,
      expect.any(String),
      expect.any(String),
    );
  });
});

describe('hashIp (re-export)', () => {
  it('is deterministic and 32 hex chars', () => {
    expect(hashIp('9.9.9.9')).toMatch(/^[0-9a-f]{32}$/);
    expect(hashIp('9.9.9.9')).toBe(hashIp('9.9.9.9'));
  });
});
