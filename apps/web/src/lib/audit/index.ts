import { createServerSupabaseClient } from '@/lib/supabase/server';

export interface AuditEntry {
  clinic_id: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entity_type: string;
  entity_id: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
}

function redactAuditValues(value: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!value) return null;
  return { redacted: true, fields: Object.keys(value).sort() };
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: internalUser, error: userLookupError } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', user.id)
      .maybeSingle();

    if (userLookupError || !internalUser) {
      console.error('Audit log user lookup failed');
      return;
    }

    const { error } = await supabase.from('audit_logs').insert({
      clinic_id: entry.clinic_id,
      user_id: internalUser.id,
      action: entry.action,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      // Keep changed-field metadata without copying potentially clinical values.
      old_values: redactAuditValues(entry.old_values),
      new_values: redactAuditValues(entry.new_values),
      ip_address: null,
      user_agent: null,
    });

    if (error) {
      console.error('Audit log write failed');
    }
  } catch {
    console.error('Audit log exception');
  }
}
