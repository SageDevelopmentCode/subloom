import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { BenchGate } from '@/components/bench/bench-gate';
import { EditScreen } from '@/components/ui/edit-screen';
import { Note } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { saveNote } from '@/lib/bench-api';
import { haptics } from '@/lib/haptics';
import { markChanged } from '@/lib/just-changed';
import type { Match } from '@/lib/match';
import { firstName } from '@/lib/sub-options';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useMatchAction } from '@/lib/use-match-action';

/** The database has the same limit. */
const MOST = 300;

export default function PrivateNote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BenchGate id={id}>{(match) => <NoteForm match={match} />}</BenchGate>;
}

function NoteForm({ match }: { match: Match }) {
  const { doing, problem, run } = useMatchAction();
  const [saved] = useState(match.bench?.note ?? '');
  const [note, setNote] = useState(saved);
  const [done, setDone] = useState<string | null>(null);
  const changed = note.trim() !== saved;
  useLeaveGuard(changed && !done, 'Your note will be lost.');
  const name = firstName(match.sub?.name);

  async function save() {
    if (!changed) return router.back();
    if (!(await run('note', 'saving a private note', () => saveNote(match.id, note)))) return;
    setDone('Saved');
    markChanged(['note']);
    haptics.press();
    AccessibilityInfo.announceForAccessibility('Saved');
    setTimeout(() => router.back(), 420);
  }

  return (
    <EditScreen title="Private note" lead={`What helps when you call ${name}.`} problem={problem} saving={doing === 'note'} done={done} onSave={save}>
      <TextField
        name="note"
        label="Your note"
        aside={note.length > MOST - 60 ? `${MOST - note.length} left` : undefined}
        value={note}
        onChangeText={setNote}
        placeholder="Knows the Maple Room. Calm at drop-off."
        maxLength={MOST}
        multiline
        autoFocus={!saved}
      />
      <Note icon="lock">{`Only you see this. ${name} never does, and it goes away if they leave your bench.`}</Note>
    </EditScreen>
  );
}
