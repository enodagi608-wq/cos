import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/lib/admin/auth', () => ({ requireAdmin: mocks.requireAdmin }));

import { GET as listSupportAccess, POST as createSupportRequest } from '../route';
import { GET as readSupportCase } from '../[grantId]/patients/[patientId]/route';

function jsonRequest(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('support patient-data role boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({
      supabase: { rpc: mocks.rpc, from: mocks.from },
      internalUserId: '12000000-0000-4000-8000-000000000002',
      role: 'super_admin',
    });
  });

  it('does not let Super Admin list support access metadata', async () => {
    const response = await listSupportAccess();
    expect(response.status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('does not let Super Admin create a support access request', async () => {
    const response = await createSupportRequest(jsonRequest('http://localhost/api/admin/support-access', 'POST', {
      clinic_id: '32000000-0000-4000-8000-000000000001',
      patient_id: '52000000-0000-4000-8000-000000000001',
      reason: 'Admin must not request patient access',
      categories: ['patient_demographics'],
    }));
    expect(response.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('does not let Super Admin call the patient-case endpoint', async () => {
    const response = await readSupportCase(new Request('http://localhost/api/admin/support-access/grant/patients/patient'), {
      params: Promise.resolve({ grantId: '71000000-0000-4000-8000-000000000001', patientId: '52000000-0000-4000-8000-000000000001' }),
    });
    expect(response.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
