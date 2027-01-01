import type { Metadata } from 'next';

import { Frame } from '@/components/frame';
import { anonymous } from '@/lib/supabase';
import { isToken } from '@/lib/token';

import { StopIt, type State } from './stop-it';

export const metadata: Metadata = { title: 'This was not me · Subloom' };

/** Only looks. Email scanners open links too, so nothing stops until someone presses the button. */
export default async function NotMePage({ params }: PageProps<'/not-me/[token]'>) {
  const { token } = await params;
  return (
    <Frame>
      <StopIt token={token} now={await load(token)} />
    </Frame>
  );
}

async function load(token: string): Promise<State> {
  if (!isToken(token)) return 'gone';
  const { data, error } = await anonymous().rpc('not_me_page', { key: token });
  if (error) throw error;
  return (data as { state: State }).state;
}
