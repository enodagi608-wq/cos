export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { notFound, internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { buildInvoicePdf } from '@/lib/billing/pdf';
import { getServiceClient } from '@/lib/supabase/service';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).view('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'No access to invoices' }, { status: 403 });
    }

    const { invoiceId } = await params;
    const service = getServiceClient();

    const { data: invoice, error } = await service
      .from('invoices')
      .select('*')
      .eq('id', invoiceId)
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)
      .maybeSingle();

    if (error || !invoice) return notFound('Invoice not found');

    const { data: clinic } = await service
      .from('clinics')
      .select('name, slug')
      .eq('id', clinicId)
      .single();

    const planName = invoice.plan_id
      ? (await service.from('subscription_plans').select('name').eq('id', invoice.plan_id).maybeSingle()).data?.name ?? null
      : null;

    const pdf = await buildInvoicePdf({
      invoice: invoice as never,
      clinicName: clinic?.name ?? 'Clinic',
      clinicSlug: clinic?.slug ?? 'clinic',
      planName,
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${(invoice.invoice_number ?? invoice.id).replace(/[^a-zA-Z0-9-]/g, '')}.pdf"`,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Invoice PDF failed:', error);
    return internalError();
  }
}
