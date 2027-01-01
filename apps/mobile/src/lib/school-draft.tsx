import 'expo-sqlite/localStorage/install';

import { useRef, useState } from 'react';

import type { QuestionId as SchoolQuestionId } from '@/lib/questions';
import type { SubQuestionId } from '@/lib/sub-questions';

/** The two sign-ups share their first questions, so a name typed in one is there in the other. */
type QuestionId = SchoolQuestionId | SubQuestionId | SafetyDraft | 'new-email';
/** Something for our team that is not sent yet, by what it is about. */
type SafetyDraft = `safety:${string}`;

const PREFIX = 'school-draft:';
const HOUR = 60 * 60 * 1000;

function read<T>(question: QuestionId): Partial<T> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(PREFIX + question) ?? '{}');
    // eslint-disable-next-line no-restricted-syntax -- A damaged draft just means typing one answer again.
  } catch {
    return {};
  }
}

/**
 * Keeps a half-finished answer on the phone, so closing the app loses nothing. Starts from what the
 * server has and puts anything newer on top. Photos never go in here.
 */
export function useDraft<T extends object>(question: QuestionId, saved: T) {
  const [values, setValues] = useState<T>(() => ({ ...saved, ...read<T>(question) }));

  // Two changes can come before the screen is drawn again. The second must not undo the first.
  const latest = useRef(values);

  function change(patch: Partial<T>) {
    latest.current = { ...latest.current, ...patch };
    setValues(latest.current);
    globalThis.localStorage?.setItem(PREFIX + question, JSON.stringify(latest.current));
  }

  return [values, change] as const;
}

/** Call once an answer is safely on the server. */
export function clearDraft(question: QuestionId) {
  globalThis.localStorage?.removeItem(PREFIX + question);
}

/** On sign-out, so the next person to use this phone doesn't see someone else's answers. */
export function clearDrafts() {
  const storage = globalThis.localStorage;
  const keys = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage.key(i));
  for (const key of keys) if (key?.startsWith(PREFIX)) storage.removeItem(key);
}

/** Remembers that a code was sent, so leaving to read the email comes back to the boxes. */
export function codeSent(email: string) {
  globalThis.localStorage?.setItem(`${PREFIX}code`, JSON.stringify({ email, sentAt: Date.now() }));
}

/** The code someone is waiting for, for as long as it works. */
export function waitingCode() {
  const { email, sentAt = 0 } = read<{ email: string; sentAt: number }>('code');
  return email && Date.now() - sentAt < HOUR ? { email, sentAt } : null;
}
