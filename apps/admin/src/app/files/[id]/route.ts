import { NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/require-admin';
import { isId } from '@/lib/schools';

const LINK_SECONDS = 300;

/** Opens a paper or photo through a link that stops working after five minutes. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) return gone();

  const { data } = await supabase.from('school_documents').select('path').eq('id', id).maybeSingle();
  if (!data?.path) return gone();
  const link = await supabase.storage.from('school-documents').createSignedUrl(data.path, LINK_SECONDS);
  if (link.error) return gone();

  return NextResponse.redirect(link.data.signedUrl, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
}

function gone() {
  return new NextResponse('This file is no longer here.', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
}
