import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { GET, PUT } from '../patients/[patientId]/notes/route';

const clinicId = '34000000-0000-4000-8000-000000000001';
const patientId = '54000000-0000-4000-8000-000000000001';
const userId = '14000000-0000-4000-8000-000000000002';

function makeRequest(method: string, body?: unknown) {
  return new NextRequest(`http://localhost/api/patients/${patientId}/notes`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
  });
}

function makeChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'upsert', 'update']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  chain.single = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('patient notes API route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('allows receptionists to read and save patient-specific notes without querying patients base table', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'receptionist',
      internalUserId: userId,
    });

    mocks.rpc.mockResolvedValue({
      data: { data: [{ id: patientId, name: 'Alice' }], total: 1 },
      error: null,
    });

    const getChain = makeChain({ data: { notes: 'Prefers afternoon slot', updated_at: '2026-09-15T10:00:00Z' }, error: null });
    mocks.from.mockImplementation((table: string) => {
      if (table === 'patient_notes') return getChain;
      throw new Error(`Unexpected table access: ${table}`);
    });

    const getRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({
      patient_id: patientId,
      notes: 'Prefers afternoon slot',
    });

    const upsertChain = makeChain({ data: { notes: 'Needs wheelchair access', updated_at: '2026-09-15T11:00:00Z' }, error: null });
    mocks.from.mockImplementation((table: string) => {
      if (table === 'patient_notes') return upsertChain;
      throw new Error(`Unexpected table access: ${table}`);
    });

    const putRes = await PUT(makeRequest('PUT', { notes: 'Needs wheelchair access' }), {
      params: Promise.resolve({ patientId }),
    });
    expect(putRes.status).toBe(200);
    expect(await putRes.json()).toMatchObject({
      patient_id: patientId,
      notes: 'Needs wheelchair access',
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      'list_reception_patient_directory',
      expect.objectContaining({ p_clinic_id: clinicId, p_patient_ids: [patientId] }),
    );
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        clinic_id: clinicId,
        action: 'UPDATE',
        entity_type: 'patient_notes',
        entity_id: patientId,
      }),
    );
  });

  it('allows doctors to read and update patient-specific notes scoped by clinic', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'doctor',
      internalUserId: userId,
    });

    const patientChain = makeChain({ data: { id: patientId, notes: 'Clinical context' }, error: null });
    const noteUpsertChain = makeChain({ data: { notes: 'Follow up in 2 weeks', updated_at: '2026-09-15T12:00:00Z' }, error: null });

    mocks.from.mockImplementation((table: string) => {
      if (table === 'patients') return patientChain;
      if (table === 'patient_notes') return noteUpsertChain;
      throw new Error(`Unexpected table: ${table}`);
    });

    const res = await PUT(makeRequest('PUT', { notes: '  Follow up in 2 weeks  ' }), {
      params: Promise.resolve({ patientId }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      patient_id: patientId,
      notes: 'Follow up in 2 weeks',
    });
  });

  it('rejects disallowed roles, invalid UUIDs, and oversized/extra fields', async () => {
    const invalidIdRes = await PUT(makeRequest('PUT', { notes: 'hello' }), {
      params: Promise.resolve({ patientId: 'not-a-uuid' }),
    });
    expect(invalidIdRes.status).toBe(400);

    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'support',
      internalUserId: userId,
    });
    const forbiddenRes = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(forbiddenRes.status).toBe(403);

    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'doctor',
      internalUserId: userId,
    });
    const extraFieldRes = await PUT(makeRequest('PUT', { notes: 'ok', extra: true }), {
      params: Promise.resolve({ patientId }),
    });
    expect(extraFieldRes.status).toBe(400);

    const tooLongRes = await PUT(makeRequest('PUT', { notes: 'x'.repeat(2001) }), {
      params: Promise.resolve({ patientId }),
    });
    expect(tooLongRes.status).toBe(400);
  });

  it('returns 404 when patient is outside clinic or missing', async () => {
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'receptionist',
      internalUserId: userId,
    });
    mocks.rpc.mockResolvedValue({ data: { data: [], total: 0 }, error: null });

    const res = await PUT(makeRequest('PUT', { notes: 'hi' }), {
      params: Promise.resolve({ patientId }),
    });
    expect(res.status).toBe(404);
  });

  it('handles NextResponse auth errors cleanly', async () => {
    mocks.requireClinicAccess.mockRejectedValue(NextResponse.json({ code: 'UNAUTHORIZED' }, { status: 401 }));
    const res = await GET(makeRequest('GET'), { params: Promise.resolve({ patientId }) });
    expect(res.status).toBe(401);
  });
});
