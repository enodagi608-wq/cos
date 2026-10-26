import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createPublicBooking,
  verifySlotAvailability,
  findOrCreatePatient,
  hashIp,
  resolvePublicClinic,
  resolveBookingEntities,
} from '../booking';
import type { PublicBookingInput } from '@/lib/validators/public-booking';

vi.mock('@/lib/scheduling/slots', () => ({
  generateSlots: vi.fn(),
}));

import { generateSlots } from '@/lib/scheduling/slots';
const mockedGenerateSlots = vi.mocked(generateSlots);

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

const CLINIC = { id: UUID, slug: 'hope-clinic', name: 'Hope Clinic', timezone: 'Asia/Riyadh', slot_interval_minutes: 15 };
const DOCTOR = { id: UUID2, name: 'Dr. Sara' };
const SERVICE = {
  id: UUID3,
  name: 'Checkup',
  price: 100,
  duration_minutes: 30,
  before_buffer: 5,
  after_buffer: 5,
  preparation_minutes: 0,
  cleaning_minutes: 0,
};

const VALID_INPUT: PublicBookingInput = {
  clinic_slug: 'hope-clinic',
  doctor_id: UUID2,
  service_id: UUID3,
  date: '2026-08-10',
  start_time: '2026-08-10T09:00:00.000Z',
  patient: {
    first_name: 'Sara',
    last_name: 'Ali',
    phone: '+966501234567',
    email: '',
    consent_for_treatment: true,
    consent_for_data_processing: true,
  },
  idempotency_key: UUID,
  source: 'online_booking',
};

function makeDefaultHandler(overrides: Partial<Record<string, unknown>> = {}): RowHandler {
  const pick = (key: string, fallback: unknown) => (key in overrides ? overrides[key] : fallback);
  let insertCount = 0;
  return async (table, ops) => {
    const isInsert = ops.some(o => o.op === 'insert');
    const isSelect = ops.some(o => o.op === 'select');

    if (table === 'clinics' && isSelect) return { data: pick('clinic', CLINIC) };
    if (table === 'doctors' && isSelect) return { data: pick('doctor', DOCTOR) };
    if (table === 'services' && isSelect) return { data: pick('service', SERVICE) };
    if (table === 'doctor_services') return { data: pick('doctorService', null) };
    if (table === 'booking_idempotency' && isInsert) {
      return { data: null, error: pick('idempotencyInsertError', null) };
    }
    if (table === 'booking_idempotency' && isSelect) return { data: pick('existingIdempotency', null) };
    if (table === 'appointments' && isInsert) {
      insertCount += 1;
      if (pick('appointmentInsertError', null)) {
        return { data: null, error: pick('appointmentInsertError', null) };
      }
      return {
        data: {
          id: `appt-${insertCount}`,
          appointment_number: 'A-2026-0001',
          status: 'pending',
          start_time: '2026-08-10T09:00:00.000Z',
          end_time: '2026-08-10T09:30:00.000Z',
          confirmation_token: `tok-${insertCount}`,
          patient_id: 'patient-1',
        },
        error: null,
      };
    }
    if (table === 'appointments' && isSelect) return { data: pick('existingAppointment', null) };
    if (table === 'appointment_status_history' && isInsert) return { data: null, error: null };
    if (table === 'patients' && isInsert) return { data: { id: 'patient-1' }, error: null };
    if (table === 'patients' && isSelect) return { data: pick('existingPatient', null) };
    if (table.startsWith('rpc:generate_appointment_number')) {
      return { data: pick('appointmentNumber', 'A-2026-0001'), error: null };
    }
    return { data: null, error: null };
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('hashIp', () => {
  it('returns a deterministic 32-char hex hash', () => {
    const a = hashIp('1.2.3.4');
    const b = hashIp('1.2.3.4');
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(hashIp('5.6.7.8'));
  });
});

describe('resolvePublicClinic', () => {
  it('returns clinic when published', async () => {
    const client = makeClient(makeDefaultHandler());
    const result = await resolvePublicClinic(client as never, 'hope-clinic');
    expect(result?.id).toBe(UUID);
  });

  it('returns null when not found', async () => {
    const client = makeClient(makeDefaultHandler({ clinic: null }));
    const result = await resolvePublicClinic(client as never, 'unknown');
    expect(result).toBeNull();
  });
});

describe('resolveBookingEntities', () => {
  it('resolves doctor and service with link overrides', async () => {
    const handler = makeDefaultHandler({
      doctorService: { doctor_id: UUID2, service_id: UUID3, price_override: 120, before_buffer_override: 10, after_buffer_override: null },
    });
    const client = makeClient(handler);
    const result = await resolveBookingEntities(client as never, { clinicId: UUID, doctorId: UUID2, serviceId: UUID3 });
    expect(result?.service.price).toBe(120);
    expect(result?.service.before_buffer).toBe(10);
    expect(result?.service.after_buffer).toBe(5);
  });

  it('returns null when doctor missing', async () => {
    const client = makeClient(makeDefaultHandler({ doctor: null }));
    const result = await resolveBookingEntities(client as never, { clinicId: UUID, doctorId: UUID2, serviceId: UUID3 });
    expect(result).toBeNull();
  });
});

describe('verifySlotAvailability', () => {
  it('returns true when the engine reports the slot available', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: true },
    ]);
    const client = makeClient(makeDefaultHandler());
    const ok = await verifySlotAvailability(
      client as never,
      { clinicId: UUID, doctorId: UUID2, serviceId: UUID3, date: '2026-08-10', startTime: '2026-08-10T09:00:00.000Z' },
      SERVICE,
    );
    expect(ok).toBe(true);
  });

  it('returns false when the engine reports the slot unavailable', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: false },
    ]);
    const client = makeClient(makeDefaultHandler());
    const ok = await verifySlotAvailability(
      client as never,
      { clinicId: UUID, doctorId: UUID2, serviceId: UUID3, date: '2026-08-10', startTime: '2026-08-10T09:00:00.000Z' },
      SERVICE,
    );
    expect(ok).toBe(false);
  });
});

describe('findOrCreatePatient', () => {
  it('returns existing patient without creating', async () => {
    const client = makeClient(makeDefaultHandler({ existingPatient: { id: 'p1', name: 'Sara Ali' } }));
    const result = await findOrCreatePatient(client as never, UUID, VALID_INPUT.patient);
    expect(result).toEqual({ id: 'p1', created: false });
  });

  it('creates a new patient with consent defaults', async () => {
    let insertedPatient: Record<string, unknown> | undefined;
    const client = makeClient(async (table, ops) => {
      if (table === 'patients' && ops.some((op) => op.op === 'insert')) {
        const insertOp = ops.find((op) => op.op === 'insert') as { args?: unknown[] } | undefined;
        insertedPatient = insertOp?.args?.[0] as Record<string, unknown>;
        return { data: { id: 'patient-1' }, error: null };
      }
      if (table === 'patients') return { data: null, error: null };
      return { data: null, error: null };
    });
    const result = await findOrCreatePatient(client as never, UUID, VALID_INPUT.patient);
    expect(result).toEqual({ id: 'patient-1', created: true });
    expect(insertedPatient).toMatchObject({
      first_name: 'Sara',
      last_name: 'Ali',
      name: 'Sara Ali',
      consent_for_treatment: true,
      consent_for_data_processing: true,
      consent_for_contact: true,
    });
  });
});

describe('createPublicBooking', () => {
  it('creates appointment and idempotency record; PostgreSQL records history', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: true },
    ]);
    const seen: string[] = [];
    const handler: RowHandler = async (table, ops) => {
      seen.push(table);
      return makeDefaultHandler()(table, ops);
    };
    const client = makeClient(handler);

    const result = await createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'));

    expect(result.appointment.status).toBe('pending');
    expect(result.appointment.appointment_number).toBe('A-2026-0001');
    expect(result.appointment.confirmation_token).toBe('tok-1');
    expect(seen).not.toContain('appointment_status_history');
    expect(seen).toContain('booking_idempotency');
    expect(seen).toContain('rpc:generate_appointment_number');
  });

  it('returns the existing appointment on duplicate idempotency key', async () => {
    const client = makeClient(
      makeDefaultHandler({
        idempotencyInsertError: { code: '23505', message: 'duplicate key value violates unique constraint' },
        existingIdempotency: { clinic_id: UUID, idempotency_key: UUID, appointment_id: 'appt-existing' },
        existingAppointment: {
          id: 'appt-existing',
          appointment_number: 'A-2026-0001',
          status: 'confirmed',
          start_time: '2026-08-10T09:00:00.000Z',
          end_time: '2026-08-10T09:30:00.000Z',
          confirmation_token: 'tok-existing',
          patient_id: 'patient-1',
        },
      }),
    );

    const result = await createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'));
    expect(result.appointment.id).toBe('appt-existing');
    expect(result.appointment.status).toBe('confirmed');
    expect(mockedGenerateSlots).not.toHaveBeenCalled();
  });

  it('throws CLINIC_NOT_FOUND for unpublished clinics', async () => {
    const client = makeClient(makeDefaultHandler({ clinic: null }));
    await expect(createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'))).rejects.toThrow('CLINIC_NOT_FOUND');
  });

  it('throws ENTITY_NOT_AVAILABLE when doctor or service is not public', async () => {
    const client = makeClient(makeDefaultHandler({ doctor: null }));
    await expect(createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'))).rejects.toThrow('ENTITY_NOT_AVAILABLE');
  });

  it('throws SLOT_UNAVAILABLE when the slot is no longer available', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([]);
    const client = makeClient(makeDefaultHandler());
    await expect(createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'))).rejects.toThrow('SLOT_UNAVAILABLE');
  });

  it('throws SLOT_UNAVAILABLE on DB unique-conflict (23505) from a race', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: true },
    ]);
    const client = makeClient(
      makeDefaultHandler({ appointmentInsertError: { code: '23505', message: 'duplicate key value violates unique constraint' } }),
    );
    await expect(createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'))).rejects.toThrow('SLOT_UNAVAILABLE');
  });

  it('throws NUMBER_GENERATION_FAILED when the sequence RPC fails', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: true },
    ]);
    const client = makeClient(makeDefaultHandler({ appointmentNumber: null }));
    await expect(createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'))).rejects.toThrow('NUMBER_GENERATION_FAILED');
  });

  it('computes end_time and buffers from service duration and buffers', async () => {
    mockedGenerateSlots.mockResolvedValueOnce([
      { start_time: '2026-08-10T09:00:00.000Z', end_time: '2026-08-10T09:30:00.000Z', available: true },
    ]);
    let inserted: Record<string, unknown> | null = null;
    const base = makeDefaultHandler();
    const handler: RowHandler = async (table, ops) => {
      if (table === 'appointments' && ops.some(o => o.op === 'insert')) {
        const insertOp = ops.find(o => o.op === 'insert')!;
        inserted = (insertOp.args as Record<string, unknown>[])[0] as Record<string, unknown>;
      }
      return base(table, ops);
    };
    const client = makeClient(handler);

    await createPublicBooking(client as never, VALID_INPUT, hashIp('1.2.3.4'));

    expect(inserted).not.toBeNull();
    expect(inserted!.end_time).toBe('2026-08-10T09:30:00.000Z');
    expect(inserted!.buffer_start).toBe('2026-08-10T08:55:00.000Z');
    expect(inserted!.buffer_end).toBe('2026-08-10T09:35:00.000Z');
    expect(inserted!.total_occupied_minutes).toBe(40);
    expect(inserted!.source).toBe('online_booking');
    expect(inserted!.confirmation_token).toBeTruthy();
  });
});
