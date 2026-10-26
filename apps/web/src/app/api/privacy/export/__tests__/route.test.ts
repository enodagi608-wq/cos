import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireClinicAccess: vi.fn(),
  hasRecentAuthentication: vi.fn(),
  writeAuditLog: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  role: 'owner',
  tableRows: {} as Record<string, unknown[]>,
}));

vi.mock('@/lib/api/utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/utils')>('@/lib/api/utils');
  return {
    ...actual,
    requireClinicAccess: mocks.requireClinicAccess,
    hasRecentAuthentication: mocks.hasRecentAuthentication,
  };
});
vi.mock('@/lib/api/security', () => ({ assertJsonRequest: vi.fn(), assertSameOrigin: vi.fn() }));
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { POST } from '../route';

const clinicId = '32000000-0000-4000-8000-000000000001';

function request(body: unknown) {
  return new NextRequest('http://localhost:3000/api/privacy/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function createBuilder(table: string) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    limit: vi.fn(async () => ({ data: mocks.tableRows[table] ?? [], error: null })),
    maybeSingle: vi.fn(async () => ({
    data: { id: clinicId, name: 'Clinic A', email: 'clinic@example.test' }, error: null,
    })),
  };
  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.in.mockReturnValue(builder);
  return builder;
}

describe('clinic privacy export authorization and manifest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'owner';
    mocks.tableRows = {
      patients: [{ id: 'patient-a', first_name: 'A', identity_hash: 'hash-secret', auth_uid: 'auth-secret' }],
      attachments: [{ id: 'attachment-a', patient_id: 'patient-a', file_url: 'private/path.pdf', file_type: 'application/pdf' }],
    };
    mocks.from.mockImplementation((table: string) => createBuilder(table));
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    const supabase = { from: mocks.from, rpc: mocks.rpc };
    mocks.requireClinicAccess.mockResolvedValue({ supabase, clinicId, role: mocks.role, user: { id: 'auth-owner' } });
    mocks.requireClinicAccess.mockImplementation(async () => ({ supabase, clinicId, role: mocks.role, user: { id: 'auth-owner' } }));
    mocks.hasRecentAuthentication.mockResolvedValue(true);
    mocks.writeAuditLog.mockResolvedValue(undefined);
  });

  it('denies clinic managers even when they have clinic access', async () => {
    mocks.role = 'manager';
    const response = await POST(request({ format: 'json' }));
    expect(response.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('requires a recent authenticated session', async () => {
    mocks.hasRecentAuthentication.mockResolvedValue(false);
    const response = await POST(request({ format: 'json' }));
    expect(response.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('applies the database rate limit before reading clinic data', async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    const response = await POST(request({ format: 'json' }));
    expect(response.status).toBe(429);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('filters clinic rows and redacts attachment paths and identity secrets', async () => {
    const response = await POST(request({ format: 'json' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const document = await response.json();
    expect(document.manifest.complete).toBe(false);
    expect(document.manifest.completeness_note).toMatch(/Partial export/);
    expect(document.manifest.exclusions.some((item: { category: string }) => item.category === 'uploaded_file_bytes')).toBe(true);
    expect(document.data.patients[0]).not.toHaveProperty('identity_hash');
    expect(document.data.patients[0]).not.toHaveProperty('auth_uid');
    expect(document.data.attachments[0]).not.toHaveProperty('file_url');
    expect(mocks.writeAuditLog).toHaveBeenCalledOnce();
  });
});
