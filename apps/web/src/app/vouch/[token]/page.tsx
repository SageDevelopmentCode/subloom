import type { Metadata } from 'next';

import { Frame } from '@/components/frame';
import { Message } from '@/components/message';
import { anonymous } from '@/lib/supabase';
import { isToken } from '@/lib/token';

import { VouchForm } from './vouch-form';

export const metadata: Metadata = { title: 'Vouch · Subloom' };

type Page = { state: 'open'; sub: string; name: string; title: string; place: string } | { state: 'answered' | 'gone' };

/** Only looks. Email scanners open links too, so nothing is used up until someone presses a button. */
export default async function VouchPage({ params }: PageProps<'/vouch/[token]'>) {
  const { token } = await params;
  const page = await load(token);
  return (
    <Frame>
      {page.state === 'open' ? (
        <VouchForm token={token} sub={page.sub} name={page.name} job={`${page.title}, ${page.place}`} />
      ) : page.state === 'answered' ? (
        <Message title="You already answered">
          <p>Thank you. There is nothing more to do.</p>
        </Message>
      ) : (
        <Message title="This link has ended">
          <p>Links work for 14 days. If you still want to vouch, ask the person to send you a new one.</p>
        </Message>
      )}
    </Frame>
  );
}

async function load(token: string): Promise<Page> {
  if (!isToken(token)) return { state: 'gone' };
  const { data, error } = await anonymous().rpc('vouch_page', { token });
  if (error) throw error;
  return data as Page;
}
