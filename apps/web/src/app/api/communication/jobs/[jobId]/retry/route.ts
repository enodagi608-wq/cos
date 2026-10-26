export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, notFound } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { jobId } = await params;

    const { data: job } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .eq('clinic_id', clinicId)
      .single();

    if (!job) return notFound('Job not found');
    if (job.status !== 'failed') return badRequest('Only failed jobs can be retried');

    const maxRetries = job.max_retries ?? 3;
    if ((job.retry_count ?? 0) >= maxRetries) {
      return badRequest(`Max retries (${maxRetries}) reached`);
    }

    const { data, error } = await supabase
      .from('jobs')
      .update({
        status: 'pending',
        retry_count: (job.retry_count ?? 0) + 1,
        error_message: null,
        scheduled_at: new Date().toISOString(),
      })
      .eq('id', jobId)
      .select()
      .single();

    if (error) return badRequest(error.message);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'UPDATE',
      entity_type: 'job',
      entity_id: jobId,
      old_values: { status: 'failed' },
      new_values: { status: 'pending', retry_count: data.retry_count },
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
