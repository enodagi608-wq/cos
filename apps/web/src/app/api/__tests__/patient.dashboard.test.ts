import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mocks.getUser },
  })),
}));

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: vi.fn(() => ({
    from: mocks.from,
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: mocks.createSignedUrl,
      })),
    },
  })),
}));

import {
  GET as GET_MEDICAL_HISTORY,
  PUT as PUT_MEDICAL_HISTORY,
} from '../public/patient/medical-history/route';
import { GET as GET_DOCUMENT } from '../public/patient/documents/[attachmentId]/route';

const PATIENT_ID = '54000000-0000-4000-8000-000000000001';
const OTHER_PATIENT_ID = '54000000-0000-4000-8000-000000000099';
const CLINIC_ID = '34000000-0000-4000-8000-000000000001';
const RECORD_ID = '84000000-0000-4000-8000-000000000001';
const ATTACHMENT_ID = '94000000-0000-4000-8000-000000000001';

function createChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in', 'is', 'order', 'limit', 'upsert']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn().mockResolvedValue(result);
  chain.single = vi.fn().mockResolvedValue(result);
  chain.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result).then(onFulfilled);
  return chain;
}

describe('Patient Dashboard Medical History & Documents API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-patient-1' } } });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://storage.supabase.co/signed/patient-documents/file.pdf?token=abc' },
      error: null,
    });
  });

  it('rejects unauthenticated requests to medical history and document routes', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });

    const req1 = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      headers: { 'x-forwarded-for': '127.0.0.10' },
    });
    const res1 = await GET_MEDICAL_HISTORY(req1);
    expect(res1.status).toBe(401);

    const req2 = new NextRequest(`http://localhost:3000/api/public/patient/documents/${ATTACHMENT_ID}`, {
      headers: { 'x-forwarded-for': '127.0.0.10' },
    });
    const res2 = await GET_DOCUMENT(req2, { params: Promise.resolve({ attachmentId: ATTACHMENT_ID }) });
    expect(res2.status).toBe(401);
  });

  it('returns medical summary, records, and redacted documents strictly scoped to caller', async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === 'patients') {
        return createChain({
          data: [{ id: PATIENT_ID, clinic_id: CLINIC_ID, name: 'Nadia Karam' }],
          error: null,
        });
      }
      if (table === 'patient_profiles') {
        return createChain({
          data: [
            {
              patient_id: PATIENT_ID,
              blood_type: 'O+',
              allergies: ['Penicillin'],
              chronic_conditions: ['Asthma'],
              emergency_contact_name: 'Tariq Karam',
              emergency_contact_phone: '+9613111222',
              insurance_provider: 'GlobeMed',
              insurance_number: 'GM-8821',
              updated_at: '2026-10-01T10:00:00.000Z',
            },
          ],
          error: null,
        });
      }
      if (table === 'medical_records') {
        return createChain({
          data: [
            {
              id: RECORD_ID,
              clinic_id: CLINIC_ID,
              patient_id: PATIENT_ID,
              doctor_id: 'doc-1',
              record_type: 'consultation',
              title: 'Annual Checkup',
              content: 'Vitals normal. Continue current inhaler.',
              created_at: '2026-10-01T10:00:00.000Z',
              clinics: { id: CLINIC_ID, name: 'Beirut Medical Center' },
              doctors: { id: 'doc-1', name: 'Dr. Fadi Mansour' },
            },
          ],
          error: null,
        });
      }
      if (table === 'attachments') {
        return createChain({
          data: [
            {
              id: ATTACHMENT_ID,
              clinic_id: CLINIC_ID,
              patient_id: PATIENT_ID,
              medical_record_id: RECORD_ID,
              file_url: `${CLINIC_ID}/documents/${PATIENT_ID}/secret-uuid.pdf`,
              file_type: 'application/pdf',
              file_size: 204800,
              created_at: '2026-10-01T10:05:00.000Z',
              clinics: { id: CLINIC_ID, name: 'Beirut Medical Center' },
              medical_records: { id: RECORD_ID, title: 'Annual Checkup' },
            },
          ],
          error: null,
        });
      }
      return createChain({ data: null, error: null });
    });

    const req = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      headers: { 'x-forwarded-for': '127.0.0.11' },
    });
    const res = await GET_MEDICAL_HISTORY(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');

    const json = await res.json();
    expect(json.data.summary).toMatchObject({
      blood_type: 'O+',
      allergies: ['Penicillin'],
      chronic_conditions: ['Asthma'],
      emergency_contact_name: 'Tariq Karam',
      insurance_provider: 'GlobeMed',
    });
    expect(json.data.records).toHaveLength(1);
    expect(json.data.records[0]).toMatchObject({
      id: RECORD_ID,
      clinic_name: 'Beirut Medical Center',
      doctor_name: 'Dr. Fadi Mansour',
      title: 'Annual Checkup',
    });
    expect(json.data.documents).toHaveLength(1);
    expect(json.data.documents[0]).toMatchObject({
      id: ATTACHMENT_ID,
      file_name: 'medical-document-1.pdf',
      file_type: 'application/pdf',
      file_size: 204800,
      medical_record_title: 'Annual Checkup',
    });
    // Never leak internal storage paths
    expect(json.data.documents[0].file_url).toBeUndefined();
  });

  it('blocks cross-patient access to documents and signs owned documents cleanly', async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === 'patients') {
        return createChain({ data: [{ id: PATIENT_ID }], error: null });
      }
      if (table === 'attachments') {
        return createChain({
          data: {
            id: ATTACHMENT_ID,
            clinic_id: CLINIC_ID,
            patient_id: OTHER_PATIENT_ID,
            medical_record_id: null,
            file_url: `${CLINIC_ID}/documents/${OTHER_PATIENT_ID}/private.pdf`,
            file_type: 'application/pdf',
            file_size: 1024,
          },
          error: null,
        });
      }
      return createChain({ data: null, error: null });
    });

    const forbiddenReq = new NextRequest(`http://localhost:3000/api/public/patient/documents/${ATTACHMENT_ID}`, {
      headers: { 'x-forwarded-for': '127.0.0.12' },
    });
    const forbiddenRes = await GET_DOCUMENT(forbiddenReq, {
      params: Promise.resolve({ attachmentId: ATTACHMENT_ID }),
    });
    expect(forbiddenRes.status).toBe(403);
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();

    // Now test authorized owner
    mocks.from.mockImplementation((table: string) => {
      if (table === 'patients') {
        return createChain({ data: [{ id: PATIENT_ID }], error: null });
      }
      if (table === 'attachments') {
        return createChain({
          data: {
            id: ATTACHMENT_ID,
            clinic_id: CLINIC_ID,
            patient_id: PATIENT_ID,
            medical_record_id: RECORD_ID,
            file_url: `${CLINIC_ID}/documents/${PATIENT_ID}/lab-report.pdf`,
            file_type: 'application/pdf',
            file_size: 55000,
          },
          error: null,
        });
      }
      return createChain({ data: null, error: null });
    });

    const okReq = new NextRequest(`http://localhost:3000/api/public/patient/documents/${ATTACHMENT_ID}`, {
      headers: { 'x-forwarded-for': '127.0.0.13' },
    });
    const okRes = await GET_DOCUMENT(okReq, {
      params: Promise.resolve({ attachmentId: ATTACHMENT_ID }),
    });
    expect(okRes.status).toBe(200);
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      `${CLINIC_ID}/documents/${PATIENT_ID}/lab-report.pdf`,
      120,
    );
    const okJson = await okRes.json();
    expect(okJson.data).toMatchObject({
      id: ATTACHMENT_ID,
      signedUrl: 'https://storage.supabase.co/signed/patient-documents/file.pdf?token=abc',
      expiresIn: 120,
    });
  });

  it('rejects unauthenticated, cross-origin, and invalid payloads on PUT /api/public/patient/medical-history', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });

    const unauthReq = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '127.0.0.14',
      },
      body: JSON.stringify({ chronic_conditions: ['Asthma'], allergies: ['Penicillin'] }),
    });
    const unauthRes = await PUT_MEDICAL_HISTORY(unauthReq);
    expect(unauthRes.status).toBe(401);

    mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-patient-1' } } });

    const csrfReq = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
        'x-forwarded-for': '127.0.0.14',
      },
      body: JSON.stringify({ chronic_conditions: ['Asthma'], allergies: [] }),
    });
    const csrfRes = await PUT_MEDICAL_HISTORY(csrfReq);
    expect(csrfRes.status).toBe(403);

    const invalidReq = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '127.0.0.14',
      },
      body: JSON.stringify({
        chronic_conditions: ['   '],
        allergies: [],
        unexpected_field: 'nope',
      }),
    });
    const invalidRes = await PUT_MEDICAL_HISTORY(invalidReq);
    expect(invalidRes.status).toBe(400);
  });

  it('saves deduplicated chronic conditions and allergies for all linked auth_uid patient profiles', async () => {
    const upsertSpy = vi.fn().mockResolvedValue({ error: null });
    const patientsEqAuthUidSpy = vi.fn();

    mocks.from.mockImplementation((table: string) => {
      if (table === 'patients') {
        const chain: Record<string, unknown> = {};
        chain.select = vi.fn(() => chain);
        chain.eq = vi.fn((col: string, val: unknown) => {
          if (col === 'auth_uid') patientsEqAuthUidSpy(val);
          return chain;
        });
        chain.is = vi.fn(() => chain);
        chain.limit = vi.fn(() => chain);
        chain.then = (onFulfilled: (v: unknown) => unknown) =>
          Promise.resolve({ data: [{ id: PATIENT_ID }], error: null }).then(onFulfilled);
        return chain;
      }
      if (table === 'patient_profiles') {
        return {
          upsert: upsertSpy,
        };
      }
      return createChain({ data: null, error: null });
    });

    const req = new NextRequest('http://localhost:3000/api/public/patient/medical-history', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'x-forwarded-for': '127.0.0.15',
      },
      body: JSON.stringify({
        chronic_conditions: [' Type 2 Diabetes ', 'type 2 diabetes', 'Hypertension'],
        allergies: ['Penicillin', '  penicillin ', 'Peanuts'],
      }),
    });

    const res = await PUT_MEDICAL_HISTORY(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(patientsEqAuthUidSpy).toHaveBeenCalledWith('auth-patient-1');
    expect(upsertSpy).toHaveBeenCalledTimes(1);

    const [rowsArg, optsArg] = upsertSpy.mock.calls[0] as [Array<Record<string, unknown>>, Record<string, unknown>];
    expect(optsArg).toEqual({ onConflict: 'patient_id' });
    expect(rowsArg).toHaveLength(1);
    expect(rowsArg[0]).toMatchObject({
      patient_id: PATIENT_ID,
      chronic_conditions: ['Type 2 Diabetes', 'Hypertension'],
      allergies: ['Penicillin', 'Peanuts'],
    });

    const json = await res.json();
    expect(json.data).toMatchObject({
      chronic_conditions: ['Type 2 Diabetes', 'Hypertension'],
      allergies: ['Penicillin', 'Peanuts'],
    });
    expect(typeof json.data.updated_at).toBe('string');
  });
});
