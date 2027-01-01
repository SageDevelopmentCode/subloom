import { NextResponse } from 'next/server';

import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';
import { isId } from '@/lib/list';

const LINK_SECONDS = 300;

/** Opens a paper or photo through a link that stops working after five minutes. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  if (!isId(id)) return gone();

  const [school, sub, credential, lost] = await Promise.all([
    supabase.from('school_documents').select('path').eq('id', id).maybeSingle(),
    supabase.from('sub_documents').select('path').eq('id', id).maybeSingle(),
    supabase.from('sub_credentials').select('path').eq('id', id).maybeSingle(),
    supabase.from('lost_email_photos').select('path').eq('id', id).maybeSingle(),
  ]);
  for (const { error } of [school, sub, credential, lost]) if (error) await report(error, 'finding a paper or photo');
  const path = school.data?.path ?? sub.data?.path ?? credential.data?.path ?? lost.data?.path;
  if (!path) return gone();
  const bucket = school.data ? 'school-documents' : sub.data ? 'sub-documents' : credential.data ? 'sub-credentials' : 'lost-email';
  const link = await supabase.storage.from(bucket).createSignedUrl(path, LINK_SECONDS);
  if (link.error) {
    await report(link.error, 'opening a paper or photo');
    return gone();
  }

  return NextResponse.redirect(link.data.signedUrl, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
}

function gone() {
  return new NextResponse('This file is no longer here.', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
}
