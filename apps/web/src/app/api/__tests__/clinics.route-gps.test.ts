import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  writeAuditLog: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return {
    ...actual,
    requireClinicAccess: mocks.requireClinicAccess,
  };
});

vi.mock('@/lib/audit', () => ({
  writeAuditLog: mocks.writeAuditLog,
}));

import { GET, PUT } from '../clinics/[clinicId]/route';

const CLINIC_ID = '11111111-1111-4111-8111-111111111111';

function makeClinicChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'update', 'eq']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.single = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('Clinics API GPS Coordinate & Security Enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeAuditLog.mockResolvedValue(undefined);
    mocks.requireClinicAccess.mockResolvedValue({
      role: 'owner',
      supabase: { from: mocks.from },
    });
  });

  it('persists explicit Lebanon GPS coordinates for owner and writes audit log', async () => {
    const existingClinic = {
      id: CLINIC_ID,
      name: 'Cedars Care Clinic',
      country: 'Lebanon',
      timezone: 'Asia/Beirut',
      map_lat: 33.8938,
      map_lng: 35.5018,
    };
    const updatedClinic = {
      ...existingClinic,
      area: 'Hamra',
      city: 'Hamra',
      governorate: 'beirut',
      map_lat: 33.8969,
      map_lng: 35.4822,
    };

    const selectOldChain = makeClinicChain({ data: existingClinic, error: null });
    const updateChain = makeClinicChain({ data: updatedClinic, error: null });
    mocks.from.mockReturnValueOnce(selectOldChain).mockReturnValueOnce(updateChain);

    const req = new NextRequest(`http://localhost/api/clinics/${CLINIC_ID}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.2.10',
      },
      body: JSON.stringify({
        name: 'Cedars Care Clinic',
        governorate: 'beirut',
        area: 'Hamra',
        city: 'Hamra',
        timezone: 'Asia/Beirut',
        currency: 'USD',
        language: 'en',
        map_lat: 33.8969,
        map_lng: 35.4822,
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ clinicId: CLINIC_ID }) });
    const body = (await res.json()) as { map_lat?: number; map_lng?: number; country?: string };

    expect(res.status).toBe(200);
    expect(body.map_lat).toBe(33.8969);
    expect(body.map_lng).toBe(35.4822);
    expect(body.country).toBe('Lebanon');
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        clinic_id: CLINIC_ID,
        action: 'UPDATE',
        entity_type: 'clinic',
      }),
    );
  });

  it('rejects GPS coordinates outside Lebanon bounds with 400', async () => {
    const req = new NextRequest(`http://localhost/api/clinics/${CLINIC_ID}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.2.11',
      },
      body: JSON.stringify({
        name: 'Cedars Care Clinic',
        timezone: 'Asia/Beirut',
        currency: 'USD',
        language: 'en',
        map_lat: 40.7128,
        map_lng: -74.006,
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ clinicId: CLINIC_ID }) });
    expect(res.status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('blocks non-owner and non-manager roles from updating clinic GPS coordinates (403)', async () => {
    mocks.requireClinicAccess.mockResolvedValueOnce({
      role: 'receptionist',
      supabase: { from: mocks.from },
    });

    const req = new NextRequest(`http://localhost/api/clinics/${CLINIC_ID}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.2.12',
      },
      body: JSON.stringify({
        name: 'Cedars Care Clinic',
        timezone: 'Asia/Beirut',
        currency: 'USD',
        language: 'en',
        map_lat: 33.8938,
        map_lng: 35.5018,
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ clinicId: CLINIC_ID }) });
    expect(res.status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('returns clinic record on GET when authorized', async () => {
    const clinicRecord = {
      id: CLINIC_ID,
      name: 'Cedars Care Clinic',
      country: 'Lebanon',
      map_lat: 33.8938,
      map_lng: 35.5018,
    };
    mocks.from.mockReturnValueOnce(makeClinicChain({ data: clinicRecord, error: null }));

    const req = new NextRequest(`http://localhost/api/clinics/${CLINIC_ID}`);
    const res = await GET(req, { params: Promise.resolve({ clinicId: CLINIC_ID }) });
    const json = (await res.json()) as { id: string; map_lat: number };

    expect(res.status).toBe(200);
    expect(json.id).toBe(CLINIC_ID);
    expect(json.map_lat).toBe(33.8938);
  });
});
