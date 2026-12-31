import { router, type Href } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { Button } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { explainBriefly, isOffline } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { clearDraft, useDraft } from '@/lib/school-draft';

type WordsScreenProps = {
  title: string;
  lead: string;
  label: string;
  placeholder?: string;
  /** Who reads it, said before they write. */
  note: string;
  max: number;
  /** What they wrote before, to change it. */
  start?: string;
  /** They can send it without words. */
  optional?: boolean;
  /** Where it is kept on this phone until it is sent. */
  draft: `safety:${string}`;
  send: string;
  /** Finishes "Error while ...". */
  place: string;
  /** Said to a screen reader once it is there. */
  said: string;
  back: Href;
  onSend: (words: string) => Promise<void>;
  /** Reads again what changed. */
  onSent: () => Promise<unknown>;
  children?: ReactNode;
};

/** Something for our team in their own words. It stays on the phone until it is sent, also when they leave. */
export function WordsScreen({ title, lead, label, placeholder, note, max, start = '', optional = false, draft, send, place, said, back, onSend, onSent, children }: WordsScreenProps) {
  const screen = useRef<ScreenHandle>(null);
  const [{ words }, change] = useDraft(draft, { words: start });
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const missing = !optional && !words.trim();

  async function submit() {
    if (missing) {
      setTried(true);
      return screen.current?.reveal('words', 'Write a few words first.');
    }
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      await onSend(words);
      clearDraft(draft);
      // eslint-disable-next-line no-restricted-syntax -- Reading it again reports its own errors, and this is saved.
      await onSent().catch(() => {});
      haptics.press();
      setDone(true);
      AccessibilityInfo.announceForAccessibility(said);
      setTimeout(() => (router.canGoBack() ? router.back() : router.replace(back)), 420);
    } catch (error) {
      report(error, place);
      haptics.error();
      setProblem(isOffline(error) ? 'No connection, so this is not sent yet. It is saved on this phone.' : explainBriefly(error));
      busy.current = false;
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title={title} back={back} />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={send} busyLabel="Sending" busy={sending} done={done ? 'Sent' : null} onPress={submit} />
        </>
      }>
      <Text type="lead">{lead}</Text>
      <TextField
        name="words"
        label={label}
        aside={optional ? 'Optional' : undefined}
        placeholder={placeholder}
        value={words}
        onChangeText={(next) => change({ words: next })}
        error={tried && missing ? 'Write a few words first.' : null}
        multiline
        maxLength={max}
      />
      <Note icon="lock">{note}</Note>
      {children}
    </Screen>
  );
}
