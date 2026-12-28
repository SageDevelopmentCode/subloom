import { useCallback, useEffect, useRef, useState } from 'react';

import { join, type Message, type Unsent } from '@/lib/chat';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { emailMatch, fetchMessages, sendMessage } from '@/lib/match-api';
import { newId } from '@/lib/new-id';
import { report } from '@/lib/report';

// Kept while the app is open, so leaving a chat and coming back loses nothing.
const kept = new Map<string, { messages: Message[]; unsent: Unsent[]; draft: string }>();
const keep = (id: string) => kept.get(id) ?? { messages: [], unsent: [], draft: '' };

/** Forgets every chat. Call it when someone signs out. */
export function forgetChats() {
  kept.clear();
}

/** Puts words in the box of a chat, for them to look at and send. */
export function writeDraft(match: string, words: string) {
  kept.set(match, { ...keep(match), draft: words });
}

/** Writes words into the box from another screen, after whatever is there. They still send it themselves. */
export function addToDraft(match: string, words: string) {
  const before = keep(match).draft.trim();
  if (!before.includes(words)) writeDraft(match, before ? `${before}\n${words}` : words);
}

/** The words someone was in the middle of. */
export function useDraft(match: string) {
  const [draft, setDraft] = useState(() => keep(match).draft);
  const change = useCallback(
    (words: string) => {
      setDraft(words);
      writeDraft(match, words);
    },
    [match]
  );
  /** Takes what another screen wrote here. */
  const pickUp = useCallback(() => setDraft(keep(match).draft), [match]);
  return { draft, setDraft: change, pickUp };
}

const PAGE = 50;

/** The messages of one chat. A new one shows right away and says how it is going. */
export function useChat(match: Match) {
  const id = match.id;
  const [messages, setMessages] = useState(() => keep(id).messages);
  const [unsent, setUnsent] = useState(() => keep(id).unsent);
  const [loaded, setLoaded] = useState(messages.length > 0);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [atStart, setAtStart] = useState(false);
  const loadingOlder = useRef(false);

  useEffect(() => {
    kept.set(id, { ...keep(id), messages, unsent });
  }, [id, messages, unsent]);

  const load = useCallback(async () => {
    try {
      const newest = await fetchMessages(id);
      setMessages((now) => {
        // After a long time away there can be a gap between the two. Start over then, and scrolling up reads the rest.
        const touches = now.length === 0 || newest.length < PAGE || newest[0].place <= now[now.length - 1].place;
        return touches ? join(now, newest) : newest;
      });
      if (newest.length < PAGE) setAtStart(true);
      setUnsent((now) => now.filter((one) => !newest.some((sent) => sent.id === one.id)));
      setLoadError(null);
      setLoaded(true);
    } catch (error) {
      report(error, 'reading a chat');
      setLoadError(error);
    }
  }, [id]);

  // `match` is read again whenever something happens, so a new last message means there is more to read.
  const last = match.last?.at;
  useEffect(() => {
    const timer = setTimeout(load);
    return () => clearTimeout(timer);
  }, [load, last]);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0];
    if (!oldest || atStart || loadingOlder.current) return;
    loadingOlder.current = true;
    try {
      const older = await fetchMessages(id, oldest.place);
      if (older.length < PAGE) setAtStart(true);
      setMessages((now) => join(older, now));
    } catch (error) {
      // Scrolling up again tries again.
      report(error, 'reading older messages');
    } finally {
      loadingOlder.current = false;
    }
  }, [id, messages, atStart]);

  // One after another, so they arrive in the order they were written.
  const line = useRef(Promise.resolve());
  const post = useCallback(
    (one: Unsent) => {
      line.current = line.current.then(async () => {
        try {
          await sendMessage(id, one.id, one.body);
          await load();
          // They may not be looking. The server waits a moment to find out before it sends one.
          emailMatch(id, 'news').catch((error) => report(error, 'emailing about a message'));
        } catch (error) {
          report(error, 'sending a message');
          haptics.error();
          setUnsent((now) => now.map((other) => (other.id === one.id ? { ...other, state: 'failed' } : other)));
        }
      });
    },
    [id, load]
  );

  const send = useCallback(
    (body: string) => {
      const one: Unsent = { id: newId(), body: body.trim(), at: new Date().toISOString(), state: 'sending' };
      setUnsent((now) => [...now, one]);
      post(one);
    },
    [post]
  );

  const retry = useCallback(
    (key: string) => {
      const one = unsent.find((other) => other.id === key);
      if (!one || one.state === 'sending') return;
      const again: Unsent = { ...one, at: new Date().toISOString(), state: 'sending' };
      setUnsent((now) => [...now.filter((other) => other.id !== key), again]);
      post(again);
    },
    [unsent, post]
  );

  return { messages, unsent, loaded, loadError, atStart, load, loadOlder, send, retry };
}
