import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ReportGate } from '@/components/safety/report-gate';
import { WordsScreen } from '@/components/safety/words-screen';
import { useMatches } from '@/lib/matches';
import { newId } from '@/lib/new-id';
import { WORDS_MAX } from '@/lib/safety';
import { addToReport } from '@/lib/safety-api';

/** Something they remembered after sending. */
export default function MoreDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { refresh } = useMatches();
  // One for this visit, so a second try changes nothing.
  const [note] = useState(newId);
  return (
    <ReportGate id={id}>
      {(one) => (
        <WordsScreen
          title="More details"
          lead="It goes with your report."
          label="What else should we know?"
          placeholder="Who, where and when helps most"
          note={`Only our team reads this. ${one.name} never does.`}
          max={WORDS_MAX}
          draft={`safety:more:${id}`}
          send="Send"
          place="adding to a report"
          said="We got what you added."
          back={{ pathname: '/reported/[id]', params: { id } }}
          onSend={(words) => addToReport(note, id, words)}
          onSent={refresh}
        />
      )}
    </ReportGate>
  );
}
