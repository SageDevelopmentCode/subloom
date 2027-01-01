import { File, UploadType } from 'expo-file-system';

import { isProven, oldOf, same, type PhotoKind, type Standing } from '@/lib/back-in';
import { backIn, changeBackIn, dropPhotos, photoUri } from '@/lib/back-in-store';
import { callFunction } from '@/lib/functions';
import { report } from '@/lib/report';
import { supabase } from '@/lib/supabase';
import { UploadError } from '@/lib/upload';
import type { CodeWay } from '@/lib/use-email-code';

/** Which request, and proof that it is this phone's. */
const mine = () => ({ id: backIn().id ?? '', secret: backIn().secret ?? '' });

const hintOf = (error: unknown) => (error as { hint?: string } | null)?.hint;

/** The server forgets what is not sent within 3 days. The answers and the photos are still here, so it starts over with them. */
function startOver() {
  const photos = Object.fromEntries(Object.entries(backIn().photos).map(([kind, photo]) => [kind, { ...photo, sent: false }]));
  changeBackIn({ id: null, secret: null, proven: null, code: null, photos });
}

async function call<T>(action: string, body: object = {}): Promise<T> {
  try {
    return await callFunction<T>('lost-email', { do: action, ...mine(), ...body });
    // eslint-disable-next-line no-restricted-syntax -- It is thrown on, and whoever called reports it.
  } catch (error) {
    if (hintOf(error) === 'back_in_gone' && !backIn().standing) startOver();
    throw error;
  }
}

/** What came after the right code. `open`: a request with this email was there already, and this phone follows it now. */
export type Proved = 'photos' | 'has_account' | 'open' | 'too_many';
let proved: Proved = 'photos';
export const afterProof = () => proved;

/** Our own codes. A sign-in code would make an empty account for the new email. */
export const NEW_EMAIL: CodeWay = {
  async send(email) {
    let answer: { id: string; secret: string };
    try {
      answer = await call('start', { email });
      // eslint-disable-next-line no-restricted-syntax -- It is thrown on, and whoever called reports it.
    } catch (error) {
      // Started over, so once more as a new one.
      if (hintOf(error) !== 'back_in_gone') throw error;
      answer = await call('start', { email });
    }
    changeBackIn({ ...answer, code: { email, at: Date.now() }, proven: same(backIn().proven, email) ? email : null });
  },
  async check(email, code) {
    const { said, next, request, unfinished } = await call<{ said: 'right' | 'wrong' | 'old'; next?: Proved; request?: string; unfinished?: boolean }>('prove', { code });
    if (said !== 'right') return false;
    proved = next ?? 'photos';
    if (proved === 'photos') changeBackIn({ proven: email, code: null, unfinished: !!unfinished });
    if (proved === 'open' && request) {
      changeBackIn({ id: request, code: null });
      await look();
      dropPhotos();
      changeBackIn({ photos: {} });
    }
    return true;
  },
};

const sending = new Map<PhotoKind, Promise<void>>();

/** Sends one photo. Two calls for the same one share the work. */
export function sendPhoto(kind: PhotoKind): Promise<void> {
  const going = sending.get(kind);
  if (going) return going;
  const work = upload(kind).finally(() => sending.delete(kind));
  sending.set(kind, work);
  return work;
}

async function upload(kind: PhotoKind) {
  const photo = backIn().photos[kind];
  if (!photo || photo.sent) return;
  const file = new File(photoUri(photo.file));
  if (!file.exists) {
    const { [kind]: _gone, ...photos } = backIn().photos;
    changeBackIn({ photos });
    throw new UploadError('We could not find that photo. Take it once more.');
  }
  const { path, token } = await call<{ path: string; token: string }>('photo', { kind });
  const result = await file.upload(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/upload/sign/lost-email/${path}?token=${encodeURIComponent(token)}`, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    // The iOS default waits silently for a connection. This one fails, so the screen can offer a retry.
    sessionType: 'foreground',
    mimeType: 'image/jpeg',
    headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, 'Content-Type': 'image/jpeg' },
  });
  // Without the answer itself: it may hold the link.
  if (result.status < 200 || result.status >= 300) throw Object.assign(new Error(`Upload failed with ${result.status}`), { status: result.status });
  // They may have taken it again in the meantime.
  if (backIn().photos[kind]?.file === photo.file) changeBackIn({ photos: { ...backIn().photos, [kind]: { ...photo, sent: true } } });
}

/** While they go on. Whatever does not arrive is sent once more with the rest, and only then do they hear about it. */
export function sendPhotoAhead(kind: PhotoKind) {
  if (!isProven(backIn())) return;
  sendPhoto(kind).catch((error) => report(error, 'sending a photo to get back in'));
}

/** All of it, to our team. */
export async function sendRequest() {
  for (const kind of ['id_front', 'selfie'] as const) {
    // It may have been taken again while the first one was on its way.
    while (backIn().photos[kind] && !backIn().photos[kind]?.sent) await sendPhoto(kind);
  }
  await call('send', oldOf(backIn()));
  await look();
}

/** Our team has them now, so this phone lets go of them. */
export function forgetPhotos() {
  dropPhotos();
  changeBackIn({ photos: {} });
}

/** Where our team is with it. */
export async function look(): Promise<Standing> {
  const standing = await call<Standing>('look');
  changeBackIn({ standing, newEmail: standing.new_email, proven: standing.new_email });
  return standing;
}

const OFFERED = 'back-in-offered';

/** If our server is ready for this. The last answer is there right away, so nothing jumps. */
export const wasOffered = () => globalThis.localStorage?.getItem(OFFERED) === 'yes';
export async function askIfOffered(): Promise<boolean> {
  const { data, error } = await supabase.rpc('can_get_back');
  // PGRST202: our server does not know about this yet.
  if (error && error.code !== 'PGRST202') throw error;
  globalThis.localStorage?.setItem(OFFERED, data ? 'yes' : 'no');
  return !!data;
}
