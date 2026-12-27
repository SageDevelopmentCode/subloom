'use server';

import { report } from '@/lib/report';
import { anonymous } from '@/lib/supabase';
import { isToken } from '@/lib/token';
import { VOUCH_QUESTIONS } from '@mobile/lib/profile-options';

export type Answer = {
  token: string;
  knows: boolean;
  concern: boolean;
  answers: Record<string, string>;
  note: string;
  phone: string;
};
export type Sent = 'thanks' | 'answered' | 'gone' | 'failed';

/** Saves the one answer this link is good for. The database checks everything again. */
export async function sendAnswer(input: Answer): Promise<Sent> {
  const token = String(input.token);
  if (!isToken(token)) return 'gone';
  const answers = Object.fromEntries(
    VOUCH_QUESTIONS.map(({ value }) => [value, input.answers?.[value]]).filter(([, said]) => ['yes', 'somewhat', 'no'].includes(String(said)))
  );
  const { data, error } = await anonymous().rpc('answer_vouch', {
    token,
    knows: input.knows === true,
    concern: input.concern === true,
    answers,
    note: String(input.note ?? '').trim().slice(0, 1000) || undefined,
    phone: String(input.phone ?? '').trim().slice(0, 40) || undefined,
  });
  if (error) {
    await report(error, 'saving an answer from someone vouching');
    return 'failed';
  }
  return data as Sent;
}
