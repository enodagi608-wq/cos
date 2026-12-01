import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { announcementSchema } from '@/lib/admin/validators';
import { fromZodError, badRequest, notFound } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .order('starts_at', { ascending: false });
    if (error) return badRequest('Unable to load announcements');
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = announcementSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { id, ...rest } = parsed.data;
    void id;

    const { data, error } = await supabase
      .from('announcements')
      .insert({
        ...rest,
        created_by: internalUserId,
        starts_at: rest.starts_at ?? new Date().toISOString(),
      })
      .select()
      .single();

    if (error) return badRequest('Unable to create announcement');
    return NextResponse.json(data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = announcementSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);
    if (!parsed.data.id) return badRequest('Announcement id is required');

    const { id, ...update } = parsed.data;

    const { data, error } = await supabase
      .from('announcements')
      .update({ ...update, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') return notFound('Announcement not found');
      return badRequest('Unable to update announcement');
    }
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    const { supabase } = await requireSuperAdmin();

    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) return badRequest('Valid announcement id is required');

    const { error } = await supabase.from('announcements').delete().eq('id', parsedId.data);
    if (error) return badRequest('Unable to delete announcement');
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
