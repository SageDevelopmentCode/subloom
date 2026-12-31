import { WordsScreen } from '@/components/safety/words-screen';
import { pauseOf, WORDS_MAX } from '@/lib/safety';
import { tellSide } from '@/lib/safety-api';
import { useSession } from '@/lib/session';

/** Their side, or the answer to what our team asked. They can change it until it is decided. */
export default function YourSide() {
  const { account, refresh } = useSession();
  const pause = pauseOf(account);
  if (!pause) return null;
  return (
    <WordsScreen
      title={pause.question ? 'Answer our team' : 'Your side'}
      lead={pause.question ?? 'Was there a day or a moment that worried someone? Tell us what happened, in your own words.'}
      label="What happened"
      placeholder="Take your time. This stays here until you send it."
      note="Only our team reads this. You can change it until we decide."
      max={WORDS_MAX}
      start={pause.words ?? ''}
      draft={`safety:side:${pause.id}`}
      send="Send to our team"
      place="telling their side"
      said="We got your side."
      back="/paused"
      onSend={tellSide}
      onSent={refresh}
    />
  );
}
