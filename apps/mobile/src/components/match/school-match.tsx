import { router } from 'expo-router';
import { useState } from 'react';

import { HirePath } from '@/components/match/hire-path';
import { InviteFacts, Message } from '@/components/match/invite-facts';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { timeLeft, whereItStands, type Match } from '@/lib/match';
import { emailMatch, endMatch } from '@/lib/match-api';
import { firstName } from '@/lib/sub-options';
import { useMatchAction } from '@/lib/use-match-action';

/** What the school sees until there is an answer, and after a no. A yes opens the chat. */
export function SchoolMatch({ match }: { match: Match }) {
  const { doing, problem, run } = useMatchAction();
  const [asking, setAsking] = useState(false);
  const [now] = useState(() => Date.now());
  const name = firstName(match.sub!.name);
  const invited = match.status === 'invited';

  async function end() {
    if (await run('end', 'taking an invite back', () => endMatch(match.id))) setAsking(false);
  }

  return (
    <Screen
      gap={18}
      header={<PlainHeader title={match.sub!.name} back="/chat" />}
      footer={
        invited ? (
          <Button kind="secondary" label={`See ${name}'s profile`} onPress={() => router.push({ pathname: '/find/sub/[id]', params: { id: match.sub!.id } })} />
        ) : (
          <Button label="Find someone else" onPress={() => router.navigate('/find')} />
        )
      }>
      {invited ? (
        <Card style={{ gap: 14 }}>
          <Text type="title" style={{ textAlign: 'center' }}>
            {`Waiting for ${name}`}
          </Text>
          <HirePath done={0} label="Invite sent. Interview, check and visit come after a yes" />
          <Text type="body" color="muted" style={{ textAlign: 'center' }}>
            {`${timeLeft(match, now)}. We email you when they do.`}
          </Text>
        </Card>
      ) : (
        <Callout icon="leaf">
          {match.status === 'declined' ? `${name} can't join your bench right now. There may be someone else close by.` : `${whereItStands(match, now)}.`}
        </Callout>
      )}

      <Card style={{ gap: 16 }}>
        <InviteFacts match={match} />
        <Message from="You wrote">{match.message}</Message>
      </Card>

      {invited && !match.emailed && (
        <>
          <Note icon="alert" color={Colors.waitInk}>{`The email to ${name} did not go out. They can still see it in the app.`}</Note>
          <TextLink label="Send the email again" busyLabel="Sending" busy={doing === 'email'} onPress={() => run('email', 'emailing an invite again', () => emailMatch(match.id, 'invite'))} />
        </>
      )}
      {problem && !asking && <Problem>{problem}</Problem>}
      {invited && <TextLink label="Take the invite back" onPress={() => setAsking(true)} />}

      <Sheet open={asking} title="Take the invite back?" onClose={() => setAsking(false)}>
        <Text type="lead">{`${name} will see that you took it back.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Take it back" busyLabel="One moment" busy={doing === 'end'} onPress={end} />
        <Button kind="secondary" label="Keep it" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}
