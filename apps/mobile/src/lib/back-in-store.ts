import 'expo-sqlite/localStorage/install';

import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { NOTHING, type BackIn, type PhotoKind } from '@/lib/back-in';
import { prepare, forget, type Picked } from '@/lib/upload';

// Not one of the school drafts: signing out must not lose it, as that is when someone needs it.
const KEY = 'back-in';

function read(): BackIn {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    return typeof saved === 'object' && saved !== null ? { ...NOTHING, ...saved } : NOTHING;
    // eslint-disable-next-line no-restricted-syntax -- Damaged answers only mean typing two emails again.
  } catch {
    return NOTHING;
  }
}

let now = read();
const listeners = new Set<() => void>();

export const backIn = () => now;

/** Saved at once, so closing the app loses nothing. */
export function changeBackIn(part: Partial<BackIn>) {
  now = { ...now, ...part };
  globalThis.localStorage?.setItem(KEY, JSON.stringify(now));
  for (const listener of listeners) listener();
}

/** Forgets the request and the photos. */
export function clearBackIn() {
  dropPhotos();
  now = NOTHING;
  globalThis.localStorage?.removeItem(KEY);
  for (const listener of listeners) listener();
}

export function useBackIn(): BackIn {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    backIn,
    backIn
  );
}

// The photos --------------------------------------------------------------------------------------------

// iOS moves the app's folder with each update, so only the name of a file is kept.
const folder = () => new Directory(Paths.document, 'back-in');
export const photoUri = (file: string) => new File(folder(), file).uri;

/** Keeps a photo where the phone does not clean up, until our team has it. */
export async function keepPhoto(kind: PhotoKind, picked: Picked) {
  const { uri } = await prepare(picked);
  folder().create({ intermediates: true, idempotent: true });
  const file = `${kind}-${Date.now()}.jpg`;
  await new File(uri).copy(new File(folder(), file));
  if (uri !== picked.uri) forget(uri);
  forget(picked.uri);
  const before = now.photos[kind];
  changeBackIn({ photos: { ...now.photos, [kind]: { file, sent: false } } });
  if (before) forget(photoUri(before.file));
}

/** They are with our team now, and this phone keeps no copy of an ID. */
export function dropPhotos() {
  for (const photo of Object.values(now.photos)) if (photo) forget(photoUri(photo.file));
}
