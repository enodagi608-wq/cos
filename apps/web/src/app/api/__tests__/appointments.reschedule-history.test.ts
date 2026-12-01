import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});

import { GET } from '../appointments/[appointmentId]/route';

const clinicId = '34000000-0000-4000-8000-000000000001';
const appointmentId = '64000000-0000-4000-8000-000000000001';

describe('GET /api/appointments/[appointmentId] reschedule history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns reschedule_history and original_start_time from the earliest reschedule record', async () => {
    const statusHistory = [
      { id: 'sh-1', from_status: null, to_status: 'confirmed', created_at: '2026-11-01T08:00:00Z' },
    ];
    const rescheduleHistory = [
      {
        id: 'rh-1',
        appointment_id: appointmentId,
        old_start_time: '2026-11-10T09:00:00Z',
        new_start_time: '2026-11-12T11:00:00Z',
        reason: 'Appointment rescheduled',
        changed_by: 'user-1',
        changed_by_patient_id: null,
        created_at: '2026-11-02T10:00:00Z',
      },
      {
        id: 'rh-2',
        appointment_id: appointmentId,
        old_start_time: '2026-11-12T11:00:00Z',
        new_start_time: '2026-11-15T14:30:00Z',
        reason: 'Appointment rescheduled',
        changed_by: null,
        changed_by_patient_id: 'pat-1',
        created_at: '2026-11-05T15:00:00Z',
      },
    ];

    const from = vi.fn((table: string) => {
      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        is: vi.fn(() => builder),
        order: vi.fn(async () => {
          if (table === 'appointment_status_history') return { data: statusHistory, error: null };
          if (table === 'appointment_reschedule_history') return { data: rescheduleHistory, error: null };
          return { data: [], error: null };
        }),
        single: vi.fn(async () => ({
          data: {
            id: appointmentId,
            appointment_number: 'APT-2026-000010',
            start_time: '2026-11-15T14:30:00Z',
            end_time: '2026-11-15T15:00:00Z',
            status: 'rescheduled',
            patient_id: 'pat-1',
          },
          error: null,
        })),
      };
      return builder;
    });

    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from, rpc: vi.fn() },
      clinicId,
      role: 'doctor',
    });

    const res = await GET(
      new NextRequest(`http://localhost/api/appointments/${appointmentId}`),
      { params: Promise.resolve({ appointmentId }) },
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.original_start_time).toBe('2026-11-10T09:00:00Z');
    expect(json.reschedule_history).toEqual(rescheduleHistory);
    expect(json.status_history).toEqual(statusHistory);
  });

  it('falls back original_start_time to appointment.start_time when no reschedules occurred', async () => {
    const from = vi.fn((table: string) => {
      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        is: vi.fn(() => builder),
        order: vi.fn(async () => {
          if (table === 'appointment_status_history') return { data: [], error: null };
          if (table === 'appointment_reschedule_history') return { data: [], error: null };
          return { data: [], error: null };
        }),
        single: vi.fn(async () => ({
          data: {
            id: appointmentId,
            appointment_number: 'APT-2026-000011',
            start_time: '2026-11-20T10:00:00Z',
            end_time: '2026-11-20T10:30:00Z',
            status: 'confirmed',
            patient_id: 'pat-1',
          },
          error: null,
        })),
      };
      return builder;
    });

    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { from, rpc: vi.fn() },
      clinicId,
      role: 'owner',
    });

    const res = await GET(
      new NextRequest(`http://localhost/api/appointments/${appointmentId}`),
      { params: Promise.resolve({ appointmentId }) },
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.original_start_time).toBe('2026-11-20T10:00:00Z');
    expect(json.reschedule_history).toEqual([]);
  });
});
