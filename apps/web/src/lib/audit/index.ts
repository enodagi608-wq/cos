import { createServerSupabaseClient } from '@/lib/supabase/server';

export interface AuditEntry {
  clinic_id: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entity_type: string;
  entity_id: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from('audit_logs').insert({
      clinic_id: entry.clinic_id,
      user_id: user.id,
      action: entry.action,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      old_values: entry.old_values ?? null,
      new_values: entry.new_values ?? null,
      ip_address: null,
      user_agent: null,
    });

    if (error) {
      console.error('Audit log write failed:', error);
    }
  } catch (err) {
    console.error('Audit log exception:', err);
  }
}
