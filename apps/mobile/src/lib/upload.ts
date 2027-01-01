import { File, UploadType } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { DocumentKind } from '@/lib/account';
import type { FileStore } from '@/lib/files';
import { supabase } from '@/lib/supabase';

/** Something picked or photographed, not sent yet. */
export type Picked = { uri: string; name: string; type: 'image' | 'pdf'; width?: number; height?: number };

// Sharp enough to read a licence, small enough to send on a weak signal.
const LONG_SIDE = 2000;
const MAX_BYTES = 15 * 1024 * 1024;

export class UploadError extends Error {}

/** Every photo leaves as a JPEG. That also drops hidden details such as where it was taken. */
export async function prepare(picked: Picked) {
  if (picked.type === 'pdf') return { uri: picked.uri, contentType: 'application/pdf', extension: 'pdf' };

  const { width = 0, height = 0 } = picked;
  const context = ImageManipulator.manipulate(picked.uri);
  if (Math.max(width, height) > LONG_SIDE) {
    context.resize(width >= height ? { width: LONG_SIDE } : { height: LONG_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  return { uri: saved.uri, contentType: 'image/jpeg', extension: 'jpg' };
}

type SendOptions = { onProgress: (fraction: number) => void; signal: AbortSignal };

/** A file that has arrived, the way the database keeps it. */
export type SentFile = { path: string; file_name: string; content_type: string; size_bytes: number };

/** Sends one file. `name` starts the name it is kept under. Nothing points to it until it is recorded. */
export async function sendFile(bucket: string, name: string, picked: Picked, options: SendOptions): Promise<SentFile & { uri: string }> {
  const { uri, contentType, extension } = await prepare(picked);
  const file = new File(uri);
  const size = file.size;
  if (!size) throw new UploadError('We could not read that file. Try another one.');
  if (size > MAX_BYTES) throw new UploadError('That file is over 15 MB. Try a photo of it instead.');

  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new UploadError('Sign in again to send this.');

  const random = Math.random().toString(36).slice(2, 10);
  const path = `${data.session.user.id}/${name}-${Date.now()}-${random}.${extension}`;
  // supabase-js can't report progress, so this calls the same address it would.
  const result = await file.upload(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
    httpMethod: 'POST',
    uploadType: UploadType.BINARY_CONTENT,
    // The iOS default waits silently for a connection. This one fails, so the screen can offer a retry.
    sessionType: 'foreground',
    mimeType: contentType,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      'Content-Type': contentType,
    },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) options.onProgress(bytesSent / totalBytes);
    },
    signal: options.signal,
  });
  if (result.status < 200 || result.status >= 300) {
    throw Object.assign(new Error(`Upload failed with ${result.status}: ${result.body}`), { status: result.status });
  }

  return { uri, path, file_name: picked.name.slice(0, 200), content_type: contentType, size_bytes: size };
}

/** Sends one file and records it, replacing any earlier one of the same kind. */
export async function uploadDocument(store: FileStore, kind: DocumentKind, picked: Picked, options: SendOptions) {
  const { uri, ...file } = await sendFile(store.bucket, kind, picked, options);
  await store.remove(kind);
  await store.add({ kind, ...file });

  // The phone keeps no copy of an ID photo once it has been sent.
  if (picked.type === 'image') {
    if (uri !== picked.uri) forget(uri);
    if (kind !== 'proof') forget(picked.uri);
  }
}

/** Deletes a file this app made or copied. */
export function forget(uri: string) {
  try {
    new File(uri).delete();
    // eslint-disable-next-line no-restricted-syntax -- There is nothing left to delete.
  } catch {
    // Already gone, or a file the phone's photo library owns.
  }
}
