import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createServerSupabaseClient } = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({ createServerSupabaseClient }));

import { writeAuditLog } from '../index';

const internalUser = { id: 'internal-user-id' };
const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const insert = vi.fn();
const supabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn((table: string) =>
    table === 'users' ? { select } : { insert },
  ),
};

describe('writeAuditLog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'auth-user-id' } },
    });
    maybeSingle.mockResolvedValue({ data: internalUser, error: null });
    insert.mockResolvedValue({ error: null });
    createServerSupabaseClient.mockResolvedValue(supabase);
  });

  it('stores the internal user ID rather than the Supabase Auth ID', async () => {
    await writeAuditLog({
      clinic_id: 'clinic-id',
      action: 'UPDATE',
      entity_type: 'patient',
      entity_id: 'patient-id',
    });

    expect(select).toHaveBeenCalledWith('id');
    expect(eq).toHaveBeenCalledWith('auth_uid', 'auth-user-id');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        clinic_id: 'clinic-id',
        user_id: 'internal-user-id',
      }),
    );
  });

  it('does not write an audit row without an internal user mapping', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await writeAuditLog({
      clinic_id: 'clinic-id',
      action: 'UPDATE',
      entity_type: 'patient',
      entity_id: 'patient-id',
    });

    expect(insert).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('redacts field values before writing audit metadata', async () => {
    const clinicalText = 'private clinical note that must not enter audit logs';
    await writeAuditLog({
      clinic_id: 'clinic-id',
      action: 'UPDATE',
      entity_type: 'patient',
      entity_id: 'patient-id',
      old_values: { notes: clinicalText },
      new_values: { notes: 'updated clinical text', phone: '+96100000000' },
    });

    const persisted = JSON.stringify(insert.mock.calls[0]?.[0]);
    expect(persisted).not.toContain(clinicalText);
    expect(persisted).not.toContain('updated clinical text');
    expect(persisted).not.toContain('+96100000000');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      old_values: { redacted: true, fields: ['notes'] },
      new_values: { redacted: true, fields: ['notes', 'phone'] },
    }));
  });
});
