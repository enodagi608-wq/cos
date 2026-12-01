import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { GET, PUT } from '../patients/[patientId]/medical-history/route';

const clinicId = '34000000-0000-4000-8000-000000000001';
const patientId = '54000000-0000-4000-8000-000000000001';

function makeSupabaseMock({
  patientExists = true,
  profileRow = null as { patient_id: string; chronic_conditions: string[]; allergies: string[]; updated_at: string } | null,
} = {}) {
  const upsertedPayloads: Array<Record<string, unknown>> = [];

  const from = vi.fn((table: string) => {
    let upsertPayload: Record<string, unknown> | null = null;
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      is: vi.fn(() => builder),
      upsert: vi.fn((payload: Record<string, unknown>) => {
        upsertPayload = payload;
        upsertedPayloads.push(payload);
        return builder;
      }),
      maybeSingle: vi.fn(async () => {
        if (table === 'patients') {
          return { data: patientExists ? { id: patientId } : null, error: null };
        }
        if (table === 'patient_profiles') {
          return { data: profileRow, error: null };
        }
        return { data: null, error: null };
      }),
      single: vi.fn(async () => {
        if (table === 'patient_profiles' && upsertPayload) {
          return {
            data: {
              patient_id: patientId,
              chronic_conditions: upsertPayload.chronic_conditions,
              allergies: upsertPayload.allergies,
              updated_at: upsertPayload.updated_at,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      }),
    };
    return builder;
  });

  const rpc = vi.fn(async (fn: string, params: Record<string, unknown>) => {
    if (fn === 'list_reception_patient_directory') {
      const requestedIds = Array.isArray(params.p_patient_ids) ? (params.p_patient_ids as string[]) : [];
      const matches = patientExists && requestedIds.includes(patientId) ? [{ id: patientId }] : [];
      return { data: { data: matches }, error: null };
    }
    return { data: null, error: null };
  });

  return { supabase: { from, rpc }, upsertedPayloads };
}

function makeRequest(method: 'GET' | 'PUT', body?: unknown) {
  return new NextRequest(`http://localhost/api/patients/${patientId}/medical-history`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
  });
}

describe('/api/patients/[patientId]/medical-history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('allows receptionists in the same clinic to view and update chronic conditions and allergies', async () => {
    const { supabase, upsertedPayloads } = makeSupabaseMock({
      profileRow: {
        patient_id: patientId,
        chronic_conditions: ['Asthma'],
        allergies: [],
        updated_at: '2026-11-28T10:00:00Z',
      },
    });
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'receptionist' });

    const getRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({
      patient_id: patientId,
      chronic_conditions: ['Asthma'],
      allergies: [],
    });

    const putRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['Asthma', 'Diabetes'], allergies: ['Sulfa'] }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(putRes.status).toBe(200);
    expect(upsertedPayloads).toHaveLength(1);
    expect(upsertedPayloads[0]).toMatchObject({
      patient_id: patientId,
      chronic_conditions: ['Asthma', 'Diabetes'],
      allergies: ['Sulfa'],
    });
  });

  it('blocks receptionists when patient does not belong to their clinic', async () => {
    const { supabase } = makeSupabaseMock({ patientExists: false });
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'receptionist' });

    const getRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(getRes.status).toBe(404);

    const putRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['Asthma'], allergies: [] }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(putRes.status).toBe(404);
  });

  it('allows non-edit clinical/admin roles (nurse/owner/manager) to view but rejects edits', async () => {
    const { supabase } = makeSupabaseMock({
      profileRow: {
        patient_id: patientId,
        chronic_conditions: ['Hypertension'],
        allergies: ['Penicillin'],
        updated_at: '2026-11-28T10:00:00Z',
      },
    });
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'nurse' });

    const getRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toEqual({
      patient_id: patientId,
      chronic_conditions: ['Hypertension'],
      allergies: ['Penicillin'],
      updated_at: '2026-11-28T10:00:00Z',
    });

    const putRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['Asthma'], allergies: [] }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(putRes.status).toBe(403);
  });

  it('allows doctors to add and update deduplicated chronic conditions and allergies', async () => {
    const { supabase, upsertedPayloads } = makeSupabaseMock();
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'doctor' });

    const putRes = await PUT(
      makeRequest('PUT', {
        chronic_conditions: [' Type 2 Diabetes ', 'type 2 diabetes', 'Asthma'],
        allergies: ['Penicillin', '  penicillin  ', 'Latex'],
      }),
      { params: Promise.resolve({ patientId }) },
    );

    expect(putRes.status).toBe(200);
    const json = await putRes.json();
    expect(json).toMatchObject({
      patient_id: patientId,
      chronic_conditions: ['Type 2 Diabetes', 'Asthma'],
      allergies: ['Penicillin', 'Latex'],
    });
    expect(upsertedPayloads).toHaveLength(1);
    expect(upsertedPayloads[0]).toMatchObject({
      patient_id: patientId,
      chronic_conditions: ['Type 2 Diabetes', 'Asthma'],
      allergies: ['Penicillin', 'Latex'],
    });
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        clinic_id: clinicId,
        action: 'UPDATE',
        entity_type: 'patient_medical_history',
        entity_id: patientId,
      }),
    );
  });

  it('rejects invalid patient UUIDs and missing/inaccessible patients', async () => {
    const { supabase } = makeSupabaseMock({ patientExists: false });
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'doctor' });

    const badUuidRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId: 'not-a-uuid' }) });
    expect(badUuidRes.status).toBe(400);

    const notFoundRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['Asthma'], allergies: [] }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(notFoundRes.status).toBe(404);
  });

  it('rejects unexpected extra fields and empty items in payload', async () => {
    const { supabase } = makeSupabaseMock();
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: 'doctor' });

    const extraFieldRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['Asthma'], allergies: [], blood_type: 'O+' }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(extraFieldRes.status).toBe(400);

    const emptyItemRes = await PUT(
      makeRequest('PUT', { chronic_conditions: ['   '], allergies: [] }),
      { params: Promise.resolve({ patientId }) },
    );
    expect(emptyItemRes.status).toBe(400);
  });
});
