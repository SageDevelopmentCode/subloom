import type { Account, Sub } from '@/lib/account';
import { supabase } from '@/lib/supabase';
import type { TablesInsert } from '@/types/database.types';

type SubAnswers = Omit<TablesInsert<'subs'>, 'id' | 'user_id' | 'status' | 'state'>;

/** Saves part of the sign-up. The first save creates the sub. */
export async function saveSub(account: Account, answers: SubAnswers) {
  const { error } = account.sub
    ? await supabase.from('subs').update(answers).eq('id', account.sub.id)
    : await supabase.from('subs').insert(answers);
  if (error) throw error;
}

/** Sends the sub to the team, or takes it back to change something. */
export async function moveSub(sub: Sub, status: 'in_review' | 'draft') {
  const { error } = await supabase.from('subs').update({ status }).eq('id', sub.id);
  if (error) throw error;
}

/** Saves the first or second reference over whoever was there before. */
export async function saveReference(
  sub: Sub,
  position: 1 | 2,
  answers: Pick<TablesInsert<'sub_references'>, 'name' | 'email' | 'relationship'>
) {
  const { error } = await supabase
    .from('sub_references')
    .upsert({ sub_id: sub.id, position, ...answers }, { onConflict: 'sub_id,position' });
  if (error) throw error;
}
