import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  createServerSupabaseClient: vi.fn(),
  staffFrom: vi.fn(),
  staffUpdateUser: vi.fn(),
  patientFrom: vi.fn(),
  patientUpdateUser: vi.fn(),
  patientGetUser: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireAuth: mocks.requireAuth };
});

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
}));

import { PUT as updateStaffProfile } from '../profile/route';
import { PUT as updatePatientProfile } from '../public/patient/profile/route';

function makeStaffUsersChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['update', 'eq', 'select']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.single = vi.fn().mockResolvedValue(result);
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('Dashboard & Patient profile location settings APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.staffUpdateUser.mockResolvedValue({ error: null });
    mocks.patientUpdateUser.mockResolvedValue({ error: null });
    mocks.requireAuth.mockResolvedValue({
      user: { id: 'auth-uid-1', user_metadata: {} },
      supabase: {
        from: mocks.staffFrom,
        auth: { updateUser: mocks.staffUpdateUser },
      },
    });
    mocks.createServerSupabaseClient.mockResolvedValue({
      from: mocks.patientFrom,
      auth: {
        getUser: mocks.patientGetUser,
        updateUser: mocks.patientUpdateUser,
      },
    });
  });

  it('updates staff profile with normalized Lebanon governorate, area, city, and coords', async () => {
    const chain = makeStaffUsersChain({
      data: {
        id: 'user-1',
        display_name: 'Dr. Nadine',
        governorate: 'beirut',
        area: 'Hamra',
        city: 'Hamra',
        location_lat: 33.8966,
        location_lng: 35.4823,
      },
      error: null,
    });
    mocks.staffFrom.mockReturnValueOnce(chain);

    const req = new NextRequest('http://localhost/api/profile', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.1.1',
      },
      body: JSON.stringify({
        display_name: 'Dr. Nadine',
        area: 'Hamra',
        city: 'Hamra',
      }),
    });

    const res = await updateStaffProfile(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.governorate).toBe('beirut');
    expect(json.data.area).toBe('Hamra');
    expect(mocks.staffUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          governorate: 'beirut',
          area: 'Hamra',
          city: 'Hamra',
        }),
      }),
    );
  });

  it('gracefully falls back when DB location columns are not yet migrated', async () => {
    const failedColumnChain = makeStaffUsersChain({ data: null, error: { message: 'column does not exist' } });
    const fallbackChain = makeStaffUsersChain({
      data: { id: 'user-1', display_name: 'Nadia' },
      error: null,
    });
    mocks.staffFrom.mockReturnValueOnce(failedColumnChain).mockReturnValueOnce(fallbackChain);

    const req = new NextRequest('http://localhost/api/profile', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.1.2',
      },
      body: JSON.stringify({
        display_name: 'Nadia',
        area: 'Tripoli',
      }),
    });

    const res = await updateStaffProfile(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.governorate).toBe('north-lebanon');
    expect(json.data.area).toBe('Tripoli');
  });

  it('updates patient settings with Lebanon location and rejects unexpected keys', async () => {
    mocks.patientGetUser.mockResolvedValue({ data: { user: { id: 'auth-patient-1' } } });

    const selectChain: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'is']) {
      selectChain[method] = vi.fn(() => selectChain);
    }
    selectChain.maybeSingle = vi.fn().mockResolvedValue({ data: { id: 'pat-1' }, error: null });

    const updateChain: Record<string, unknown> = {};
    updateChain.update = vi.fn(() => updateChain);
    updateChain.eq = vi.fn().mockResolvedValue({ error: null });

    mocks.patientFrom.mockReturnValueOnce(selectChain).mockReturnValueOnce(updateChain);

    const req = new NextRequest('http://localhost/api/public/patient/profile', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.1.3',
      },
      body: JSON.stringify({
        communication_preferences: { email: true, sms: true, whatsapp: false },
        consent_for_contact: true,
        governorate: 'keserwan-jbeil',
        area: 'Jounieh',
        city: 'Jounieh',
      }),
    });

    const res = await updatePatientProfile(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.saved).toBe(true);
    expect(json.data.area).toBe('Jounieh');
    expect(json.data.governorate).toBe('keserwan-jbeil');

    const badReq = new NextRequest('http://localhost/api/public/patient/profile', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
        host: 'localhost',
        'x-forwarded-for': '10.0.1.4',
      },
      body: JSON.stringify({
        communication_preferences: { email: true, sms: true, whatsapp: true },
        consent_for_contact: true,
        role: 'super_admin',
      }),
    });
    const badRes = await updatePatientProfile(badReq);
    expect(badRes.status).toBe(400);
  });
});
