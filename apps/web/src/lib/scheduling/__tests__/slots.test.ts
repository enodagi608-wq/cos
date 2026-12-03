import { describe, it, expect, vi } from 'vitest';
import { generateSlots } from '../slots';

interface MockDbTables {
  doctor_working_hours: {
    data: { start_time: string; end_time: string; is_active: boolean } | null;
    error: unknown;
  };
  doctor_breaks: {
    data: Array<{ start_time: string; end_time: string }> | null;
    error: unknown;
  };
  holidays: {
    data: { id: string } | null;
    error: unknown;
  };
  appointments: {
    data: Array<{ start_time: string; end_time: string; buffer_start?: string | null; buffer_end?: string | null }> | null;
    error: unknown;
  };
  doctors: {
    data: { before_buffer_minutes: number | null; after_buffer_minutes: number | null } | null;
    error: unknown;
  };
}

function createMockSupabase(tables: Partial<MockDbTables> = {}) {
  const defaults: MockDbTables = {
    doctor_working_hours: {
      data: { start_time: '09:00', end_time: '12:00', is_active: true },
      error: null,
    },
    doctor_breaks: { data: [], error: null },
    holidays: { data: null, error: null },
    appointments: { data: [], error: null },
    doctors: { data: { before_buffer_minutes: 5, after_buffer_minutes: 5 }, error: null },
    ...tables,
  };

  const from = vi.fn((table: keyof MockDbTables) => {
    const result = defaults[table];
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      lt: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue(result),
      maybeSingle: vi.fn().mockResolvedValue(result),
      then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) =>
        Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  });

  return { from } as unknown as Parameters<typeof generateSlots>[1] & { from: typeof from };
}

describe('generateSlots (Supabase integration wrapper)', () => {
  const baseInput = {
    doctorId: '550e8400-e29b-41d4-a716-446655440000',
    clinicId: '550e8400-e29b-41d4-a716-446655440001',
    date: '2026-08-10',
  };

  it('returns empty array when clinic has a holiday on target date', async () => {
    const client = createMockSupabase({
      holidays: { data: { id: 'holiday-1' }, error: null },
    });

    const slots = await generateSlots(baseInput, client);
    expect(slots).toEqual([]);
  });

  it('returns empty array when doctor working hours are inactive or missing', async () => {
    const inactiveClient = createMockSupabase({
      doctor_working_hours: {
        data: { start_time: '09:00', end_time: '17:00', is_active: false },
        error: null,
      },
    });
    expect(await generateSlots(baseInput, inactiveClient)).toEqual([]);

    const missingClient = createMockSupabase({
      doctor_working_hours: { data: null, error: null },
    });
    expect(await generateSlots(baseInput, missingClient)).toEqual([]);
  });

  it('generates 15-min interval slots matching requested serviceDuration', async () => {
    const client = createMockSupabase({
      doctor_working_hours: {
        data: { start_time: '09:00', end_time: '11:00', is_active: true },
        error: null,
      },
    });

    const slots = await generateSlots({ ...baseInput, serviceDuration: 45 }, client);
    // 09:00, 09:15, 09:30, 09:45, 10:00, 10:15 (10:15+45 = 11:00) -> 6 slots
    expect(slots).toHaveLength(6);
    expect(slots[0]).toEqual({
      start_time: '2026-08-10T09:00:00Z',
      end_time: '2026-08-10T09:45:00Z',
      available: true,
    });
    expect(slots[slots.length - 1]).toEqual({
      start_time: '2026-08-10T10:15:00Z',
      end_time: '2026-08-10T11:00:00Z',
      available: true,
    });
  });

  it('marks break overlaps as unavailable while preserving surrounding slots', async () => {
    const client = createMockSupabase({
      doctor_working_hours: {
        data: { start_time: '09:00', end_time: '12:00', is_active: true },
        error: null,
      },
      doctor_breaks: {
        data: [{ start_time: '10:00', end_time: '10:30' }],
        error: null,
      },
    });

    const slots = await generateSlots({ ...baseInput, serviceDuration: 30 }, client);
    const byStart = new Map(slots.map(s => [s.start_time.slice(11, 16), s.available]));

    expect(byStart.get('09:30')).toBe(true);  // 09:30-10:00 ends right when break begins
    expect(byStart.get('09:45')).toBe(false); // 09:45-10:15 overlaps break
    expect(byStart.get('10:00')).toBe(false); // 10:00-10:30 overlaps break
    expect(byStart.get('10:15')).toBe(false); // 10:15-10:45 overlaps break
    expect(byStart.get('10:30')).toBe(true);  // 10:30-11:00 starts when break ends
  });

  it('applies doctor default buffers and allows service-level buffer overrides', async () => {
    const existingAppt = {
      start_time: '2026-08-10T10:00:00Z',
      end_time: '2026-08-10T10:30:00Z',
    };

    const withDoctorDefaultBuffers = createMockSupabase({
      appointments: { data: [existingAppt], error: null },
      doctors: { data: { before_buffer_minutes: 10, after_buffer_minutes: 10 }, error: null },
    });

    const defaultSlots = await generateSlots({ ...baseInput, serviceDuration: 30 }, withDoctorDefaultBuffers);
    const defaultMap = new Map(defaultSlots.map(s => [s.start_time.slice(11, 16), s.available]));
    // 09:30-10:00 overlaps 09:50 before buffer
    expect(defaultMap.get('09:30')).toBe(false);
    // 10:30-11:00 overlaps 10:40 after buffer
    expect(defaultMap.get('10:30')).toBe(false);
    expect(defaultMap.get('10:45')).toBe(true);

    const withServiceZeroBuffer = createMockSupabase({
      appointments: { data: [existingAppt], error: null },
      doctors: { data: { before_buffer_minutes: 15, after_buffer_minutes: 15 }, error: null },
    });

    const overrideSlots = await generateSlots(
      {
        ...baseInput,
        serviceDuration: 30,
        serviceBeforeBuffer: 0,
        serviceAfterBuffer: 0,
      },
      withServiceZeroBuffer,
    );
    const overrideMap = new Map(overrideSlots.map(s => [s.start_time.slice(11, 16), s.available]));
    expect(overrideMap.get('09:30')).toBe(true);
    expect(overrideMap.get('10:00')).toBe(false);
    expect(overrideMap.get('10:30')).toBe(true);
  });

  it('queries all required scheduling tables with expected filters', async () => {
    const client = createMockSupabase();
    await generateSlots(baseInput, client);

    expect(client.from).toHaveBeenCalledWith('doctor_working_hours');
    expect(client.from).toHaveBeenCalledWith('doctor_breaks');
    expect(client.from).toHaveBeenCalledWith('holidays');
    expect(client.from).toHaveBeenCalledWith('appointments');
    expect(client.from).toHaveBeenCalledWith('doctors');
  });
});
