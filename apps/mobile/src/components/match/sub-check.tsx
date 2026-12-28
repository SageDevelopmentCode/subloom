import { router } from 'expo-router';

import { HirePath } from '@/components/match/hire-path';
import { StepRows, type StepRow } from '@/components/match/step-rows';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { answerForCheck } from '@/lib/chat';
import type { Match } from '@/lib/match';
import { useSession } from '@/lib/session';
import { addToDraft } from '@/lib/use-chat';
import { dateWords } from '@/lib/when';

const PATH = ['Ordered', 'Email', 'Consent', 'Decision'];

const RIGHTS: StepRow[] = [
  { icon: 'heart', title: 'Free for you', line: 'The school pays the company.' },
  { icon: 'smile', title: 'You can say no', line: 'Your profile stays live for other schools.' },
  { icon: 'paper', title: 'You see it first if it matters', line: 'If it could cost you the job, you get a copy and time to fix mistakes.' },
];

/** What the check means for the sub: what comes, what it costs, and what never to share. */
export function SubCheck({ match }: { match: Match }) {
  const { account, session } = useSession();
  const { check, school } = match;
  const back = { pathname: '/chat/[id]', params: { id: match.id } } as const;
  const ordered = !!check?.ordered_at;
  const saved = !!check?.saved_at;

  /** They see it in the box and send it themselves. */
  function share() {
    addToDraft(match.id, answerForCheck(account?.profile.full_name ?? null, session?.user.email ?? null));
    router.dismissTo(back);
  }

  return (
    <Screen
      gap={18}
      header={<PlainHeader title="Background check" back={back} />}
      footer={
        match.status === 'talking' && !ordered ? (
          <Button label="Write my name and email" hint="Puts them in the chat for you to send" onPress={share} />
        ) : (
          <Button label="Back to chat" onPress={() => router.dismissTo(back)} />
        )
      }>
      <Card style={{ gap: 12 }}>
        {ordered && !saved && <HirePath steps={PATH} done={1} />}
        <Text type="title" style={{ textAlign: 'center' }}>
          {saved ? 'Your check is done' : ordered ? 'Check your email' : 'What to expect'}
        </Text>
        <Text type="lead" color="muted" style={{ textAlign: 'center' }}>
          {saved
            ? `${check!.company} finished it on ${dateWords(check!.finished_on!)}.`
            : ordered
              ? 'It comes from the company the school picked. Sign the form there, and look in your junk mail too.'
              : `${school?.name} orders it from a screening company. They need your full name and email, and only you can share those.`}
        </Text>
      </Card>
      <StepRows steps={RIGHTS} />
      <Callout icon="shield">Never pay for a check, and never send your Social Security number in a chat. The company asks for it on its own form.</Callout>
    </Screen>
  );
}
