import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  hasRecentAuthentication: vi.fn(),
  writeAuditLog: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  role: 'owner',
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return { ...actual, requireClinicAccess: mocks.requireClinicAccess, hasRecentAuthentication: mocks.hasRecentAuthentication };
});
vi.mock('@/lib/api/security', () => ({ assertJsonRequest: vi.fn(), assertSameOrigin: vi.fn() }));
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { POST } from '../route';

const clinicId = '33000000-0000-4000-8000-000000000001';
const request = (body: unknown) => new NextRequest('http://localhost:3000/api/privacy/deletion', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

describe('clinic deletion request workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'owner';
    const clinicBuilder = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Clinic A' }, error: null }),
    };
    const deletionBuilder = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'request-id', status: 'pending_legal_review' }, error: null }),
    };
    const supabase = {
      from: mocks.from.mockImplementation((table: string) => table === 'clinics' ? clinicBuilder : deletionBuilder),
      rpc: mocks.rpc.mockResolvedValue({ data: true, error: null }),
    };
    mocks.requireClinicAccess.mockImplementation(async () => ({ supabase, clinicId, internalUserId: 'owner-id', role: mocks.role }));
    mocks.hasRecentAuthentication.mockResolvedValue(true);
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('requires recent authentication before recording a destructive request', async () => {
    mocks.hasRecentAuthentication.mockResolvedValue(false);
    const response = await POST(request({ clinic_name_confirmation: 'Clinic A', reason_code: 'clinic_closure' }));
    expect(response.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('requires typed clinic confirmation', async () => {
    const response = await POST(request({ clinic_name_confirmation: 'Wrong Clinic', reason_code: 'clinic_closure' }));
    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('records the request as pending review and explicitly says no data was deleted', async () => {
    const response = await POST(request({ clinic_name_confirmation: 'Clinic A', reason_code: 'clinic_closure' }));
    expect(response.status).toBe(202);
    const body = await response.json();
    expect(body.request.status).toBe('pending_legal_review');
    expect(body.message).toMatch(/No clinic data has been deleted/);
    expect(mocks.rpc).toHaveBeenCalledWith('consume_privacy_operation_rate_limit', { p_operation: 'clinic_deletion_request' });
    expect(mocks.writeAuditLog).toHaveBeenCalledOnce();
  });
});
