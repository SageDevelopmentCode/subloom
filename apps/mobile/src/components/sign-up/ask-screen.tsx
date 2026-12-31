import { Redirect, useLocalSearchParams } from 'expo-router';

import { WordsScreen } from '@/components/safety/words-screen';
import type { Side } from '@/lib/account';
import { askTeam } from '@/lib/safety-api';

const WORDS = {
  look_again: {
    title: 'Look again',
    lead: 'A person reads this and checks everything once more.',
    label: 'What did we miss?',
    placeholder: 'Something that changed, or that we got wrong',
    said: 'We look again.',
  },
  not_me: {
    title: 'This is not me',
    lead: 'Two people can share a name. Tell us how we can see it is not you.',
    label: 'What is different?',
    placeholder: 'Your middle name, or where you have lived',
    said: 'We check it by hand.',
  },
} as const;

/** They ask our team for a second look. */
export function AskScreen({ side }: { side: Side }) {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  if (kind !== 'look_again' && kind !== 'not_me') return <Redirect href={`/${side}/checklist`} />;
  return (
    <WordsScreen
      {...WORDS[kind]}
      note="Never send your Social Security number. We answer by email."
      max={1000}
      optional={kind === 'look_again'}
      draft={`safety:ask:${kind}`}
      send="Send to our team"
      place="asking our team to look again"
      back={`/${side}/checklist`}
      onSend={(words) => askTeam(kind, words)}
      // The page before this one reads it again when it is back in front.
      onSent={() => Promise.resolve()}
    />
  );
}
