import type { Account, Credential, Place } from '@/lib/account';
import { report } from '@/lib/report';
import { saveSub } from '@/lib/sub-api';
import { supabase } from '@/lib/supabase';
import type { SentFile } from '@/lib/upload';
import type { TablesInsert } from '@/types/database.types';

type PlaceAnswers = Pick<TablesInsert<'sub_places'>, 'kind' | 'title' | 'place_name' | 'years' | 'age_groups'>;

/** Adds a place, or changes one. Returns its id. */
export async function savePlace(account: Account, id: string | null, answers: PlaceAnswers): Promise<string> {
  const { data, error } = id
    ? await supabase.from('sub_places').update(answers).eq('id', id).select('id').single()
    : await supabase
        .from('sub_places')
        .insert({ sub_id: account.sub!.id, ...answers })
        .select('id')
        .single();
  if (error) throw error;
  return data.id;
}

export async function removePlace(id: string) {
  const { error } = await supabase.from('sub_places').delete().eq('id', id);
  if (error) throw error;
}

export const CREDENTIALS_BUCKET = 'sub-credentials';

type CredentialAnswers = Pick<TablesInsert<'sub_credentials'>, 'kind' | 'title' | 'number' | 'good_until'> & Partial<SentFile>;

/** Adds a certificate, card or training. Returns its id. With a photo or a number, the team looks it up. */
export async function addCredential(account: Account, answers: CredentialAnswers): Promise<string> {
  const { data, error } = await supabase
    .from('sub_credentials')
    .insert({ sub_id: account.sub!.id, ...answers })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

/** Forgets one credential. The row goes first, because a photo in use can't be deleted. */
export async function deleteCredential({ id, path }: Credential) {
  const { error } = await supabase.from('sub_credentials').delete().eq('id', id);
  if (error) throw error;
  // If this fails the daily clean-up finds the photo, since nothing points to it any more.
  if (!path) return;
  const removed = await supabase.storage.from(CREDENTIALS_BUCKET).remove([path]);
  if (removed.error) report(removed.error, 'deleting a credential photo');
}

/** Forgets one for good, along with the same answer from their sign-up. */
export async function removeCredential(account: Account, credential: Credential) {
  await deleteCredential(credential);
  // Otherwise the answer from their sign-up would bring it straight back to the list.
  const last = !account.credentials.some((other) => other.kind === credential.kind && other.id !== credential.id);
  if (last) await removeTraining(account, credential.kind);
}

/** Takes back CPR or first aid from the sign-up. Someone with neither has said "None yet". */
export async function removeTraining(account: Account, kind: string) {
  const { training } = account.sub!;
  if (!training.includes(kind)) return;
  const left = training.filter((one) => one !== kind);
  await saveSub(account, { training: left.length > 0 ? left : ['none'] });
}

/** Emails someone from a place a link to vouch. */
export async function askToVouch(placeId: string, person: { name: string; email: string }) {
  await sendVouchEmail({ place_id: placeId, name: person.name.trim(), email: person.email.trim() });
}

/** Emails them once more. The server allows it once, after three days. */
export async function remindToVouch(place: Place) {
  await sendVouchEmail({ place_id: place.id, remind: true });
}

async function sendVouchEmail(body: object) {
  const { error } = await supabase.functions.invoke('ask-for-vouch', { body });
  if (!error) return;
  // The function answers with the same hints as the database, so `explain` can say what to do.
  const answer: unknown = error.context;
  if (answer instanceof Response) {
    // eslint-disable-next-line no-restricted-syntax -- An answer without a hint is still thrown below.
    const { hint } = await answer.json().catch(() => ({}));
    throw Object.assign(error, { status: answer.status, hint });
  }
  throw error;
}
