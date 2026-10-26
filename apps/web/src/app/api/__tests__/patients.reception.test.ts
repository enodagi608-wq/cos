import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  writeAuditLog: vi.fn(),
  enforceQuota: vi.fn(),
  trackUsage: vi.fn(),
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess };
});
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));
vi.mock('@/lib/billing/enforce', () => ({
  enforceQuota: mocks.enforceQuota,
  trackUsage: mocks.trackUsage,
  QuotaExceededError: class QuotaExceededError extends Error {},
}));

import { GET as listPatients, POST as createPatient } from '../patients/route';
import { GET as getPatient, PUT as updatePatient } from '../patients/[patientId]/route';

const clinicId = '34000000-0000-4000-8000-000000000001';
const patientId = '54000000-0000-4000-8000-000000000001';

function request(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(url, {
    method,
    ...(body === undefined ? {} : {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
}

describe('reception patient directory API boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireClinicAccess.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      clinicId,
      role: 'receptionist',
    });
    mocks.rpc.mockResolvedValue({ data: { data: [], total: 0 }, error: null });
    mocks.enforceQuota.mockResolvedValue(undefined);
    mocks.trackUsage.mockResolvedValue(undefined);
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('lists through the database projection and never selects the patient base table', async () => {
    mocks.rpc.mockResolvedValue({ data: { data: [{ id: patientId, name: 'Alice', phone: '+96170000000' }], total: 1 }, error: null });
    const response = await listPatients(request('http://localhost/api/patients?q=Alice&page=2&page_size=10'));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ total: 1, page: 2, data: [{ id: patientId, name: 'Alice' }] });
    expect(mocks.rpc).toHaveBeenCalledWith('list_reception_patient_directory', expect.objectContaining({
      p_clinic_id: clinicId, p_search: 'Alice', p_offset: 10, p_limit: 10,
    }));
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('creates through the restricted function and returns only directory fields', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: patientId, name: 'Alice', phone: '+96170000000', email: null, status: 'active' }, error: null });
    const response = await createPatient(request('http://localhost/api/patients', 'POST', {
      name: 'Alice', phone: '+96170000000', email: null,
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).not.toHaveProperty('notes');
    expect(mocks.rpc).toHaveBeenCalledWith('create_reception_patient', expect.objectContaining({
      p_clinic_id: clinicId, p_name: 'Alice', p_phone: '+96170000000',
    }));
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects attempts to smuggle clinical fields through receptionist registration', async () => {
    const response = await createPatient(request('http://localhost/api/patients', 'POST', {
      name: 'Alice', notes: 'sensitive clinical detail',
    }));

    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('gets and updates through limited directory functions', async () => {
    mocks.rpc.mockResolvedValue({ data: { data: [{ id: patientId, name: 'Alice', phone: '+96170000000' }], total: 1 }, error: null });
    const getResponse = await getPatient(request(`http://localhost/api/patients/${patientId}`), { params: Promise.resolve({ patientId }) });
    expect(getResponse.status).toBe(200);

    mocks.rpc.mockResolvedValue({ data: { id: patientId, name: 'Alice', phone: '+96170000001' }, error: null });
    const updateResponse = await updatePatient(request(`http://localhost/api/patients/${patientId}`, 'PUT', { phone: '+96170000001' }), { params: Promise.resolve({ patientId }) });
    expect(updateResponse.status).toBe(200);
    expect(mocks.rpc).toHaveBeenLastCalledWith('update_reception_patient', expect.objectContaining({
      p_clinic_id: clinicId, p_patient_id: patientId, p_changes: { phone: '+96170000001' },
    }));
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
