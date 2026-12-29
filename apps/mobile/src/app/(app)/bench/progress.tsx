import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { HirePath } from '@/components/match/hire-path';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { onTheirWay } from '@/lib/bench';
import { emailAgain, takeBackInvite, type KnownInvite } from '@/lib/bench-api';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { knownState } from '@/lib/known';
import { dayNames, isYourTurn, otherName, timeLeft, whereItStands, type Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { openNext } from '@/lib/open-next';
import { isWaiting, type BenchRequest } from '@/lib/schools';
import { buttonOf, nextOf, stepsDone, stepsOf, type Next } from '@/lib/steps';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { useMatchAction } from '@/lib/use-match-action';
import { useNow } from '@/lib/use-now';

/** A wide button has room to say what it does, unlike the small one over a chat. */
const WIDE: Partial<Record<Next['kind'], string>> = {
  order: 'Start the background check',
  running: 'Save the result',
  over: 'Say how it went',
  hire: 'Do the last things',
};

/** Everyone between an invite and the bench, whoever waits for the school first. Each has one button at most. */
export default function InProgress() {
  const { matches, invites, requests, loadError, refresh } = useMatches();
  const now = useNow();
  const going = onTheirWay(matches ?? [], now);
  const yours = going.filter((match) => isYourTurn(match, now));
  const theirs = going.filter((match) => !isYourTurn(match, now));
  const asked = requests.filter((one) => one.sub && isWaiting(one, now));
  const nobody = matches && going.length + invites.length + asked.length === 0;

  function find() {
    router.dismissTo('/home');
    router.navigate('/find');
  }

  return (
    <Screen
      gap={12}
      header={<PlainHeader title="In progress" back="/home" />}
      footer={
        nobody ? (
          <>
            <Button label="Find subs" onPress={find} />
            <Button kind="secondary" label="Add someone you know" onPress={() => router.replace('/bench/add')} />
          </>
        ) : undefined
      }>
      {!!loadError && <Problem>{explainBriefly(loadError)}</Problem>}
      {!matches && !loadError && <EmptyResult opacity={1} />}
      {!matches && !!loadError && (
        // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the problem above stays.
        <Button kind="secondary" label="Try again" onPress={() => void refresh().catch(() => {})} />
      )}
      {nobody && (
        <Card style={styles.empty}>
          <HirePath done={0} label="Invite, interview, check, visit" />
          <Text type="lead" color="muted" style={styles.center}>
            Nobody is on their way right now. Everyone you invite shows here until they are on your bench.
          </Text>
        </Card>
      )}
      {asked.length > 0 && <Heading>They want to join</Heading>}
      {asked.map((request) => (
        <Asked key={request.id} request={request} now={now} />
      ))}
      {yours.length > 0 && <Heading>Your turn</Heading>}
      {yours.map((match) => (
        <Going key={match.id} match={match} now={now} yours />
      ))}
      {theirs.length > 0 && <Heading>Waiting for them</Heading>}
      {theirs.map((match) => (
        <Going key={match.id} match={match} now={now} yours={false} />
      ))}
      {invites.length > 0 && <Heading>Invited by email</Heading>}
      {invites.map((invite) => (
        <Animated.View key={invite.id} layout={LinearTransition.duration(220)} exiting={FadeOut.duration(160)}>
          <Invited invite={invite} now={now} />
        </Animated.View>
      ))}
      {matches && !nobody && <Button kind="secondary" label="Find more subs" onPress={find} />}
    </Screen>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text type="strong" accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

function Face({ name }: { name: string }) {
  return (
    <View style={styles.face} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/** A sub that asked. Their profile has the answer buttons, so nobody says yes without having seen it. */
function Asked({ request, now }: { request: BenchRequest; now: number }) {
  const sub = request.sub!;
  const line = `${dayNames(request.days).replace(/^./, (letter) => letter.toUpperCase())}, $${request.rate} an hour`;
  return (
    <Card style={styles.card}>
      <View style={styles.top} accessible accessibilityLabel={`${sub.name}. ${line}. ${timeLeft(request, now)}`}>
        <Face name={sub.name} />
        <View style={styles.fill}>
          <Text type="strong">{sub.name}</Text>
          <Text type="body" color="muted">
            {line}
          </Text>
          <Text type="bodyBold" color="leaf">
            {timeLeft(request, now)}
          </Text>
        </View>
      </View>
      <Button label={`See ${firstName(sub.name)}'s profile`} style={styles.button} onPress={() => router.push({ pathname: '/find/sub/[id]', params: { id: sub.id } })} />
    </Card>
  );
}

function Going({ match, now, yours }: { match: Match; now: number; yours: boolean }) {
  const largeText = useLargeText();
  const name = otherName(match);
  const next = nextOf(match, now);
  const button = buttonOf(match, now);
  const steps = stepsOf(match);
  const done = match.status === 'talking' ? stepsDone(match) : 0;
  const line = whereItStands(match, now);
  const chat = () => router.push({ pathname: '/chat/[id]', params: { id: match.id } });
  return (
    <Card style={styles.card}>
      <Pressable
        onPressIn={haptics.select}
        onPress={chat}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${line}, ${done} of ${steps.length} steps done`}
        style={({ pressed }) => [styles.press, pressed && { opacity: 0.6 }]}>
        <View style={styles.top}>
          <Face name={name} />
          <View style={styles.fill}>
            <Text type="strong">{name}</Text>
            <Text type={yours ? 'bodyBold' : 'body'} color={yours ? 'leaf' : 'muted'}>
              {line}
            </Text>
          </View>
          <Icon name="forward" size={18} color={Colors.leaf} />
        </View>
        <HirePath steps={steps} done={done} />
      </Pressable>
      {next && button && <Button kind={yours ? 'primary' : 'secondary'} label={(!largeText && WIDE[next.kind]) || button.label} style={styles.button} onPress={() => openNext(match, next, button) || chat()} />}
    </Card>
  );
}

/** Someone the school knows, who has not answered yet. It never says whether they have an account. */
function Invited({ invite, now }: { invite: KnownInvite; now: number }) {
  const { doing, problem, run } = useMatchAction();
  const [asking, setAsking] = useState(false);
  const { line, again } = knownState(invite, now);
  const name = firstName(invite.name);

  async function email() {
    if (!(await run('email', 'emailing someone a school knows', () => emailAgain(invite.id)))) return;
    haptics.success();
    AccessibilityInfo.announceForAccessibility(`We emailed ${name}`);
  }
  async function takeBack() {
    if (await run('back', 'taking an email invite back', () => takeBackInvite(invite.id))) setAsking(false);
  }

  return (
    <Card style={styles.card}>
      <View style={styles.top} accessible accessibilityLabel={`${invite.name}, ${invite.email}, ${line}`}>
        <Face name={invite.name} />
        <View style={styles.fill}>
          <Text type="strong">{invite.name}</Text>
          <Text type="body" color="muted" numberOfLines={2}>
            {invite.email}
          </Text>
          <Text type="bodyBold" style={again === 'send' && { color: Colors.waitInk }}>
            {line}
          </Text>
        </View>
      </View>
      {problem && !asking && <Problem>{problem}</Problem>}
      <View style={styles.links}>
        {again && <TextLink icon="mail" label={again === 'send' ? 'Send the email again' : 'Send a reminder'} busyLabel="Sending" busy={doing === 'email'} onPress={email} />}
        <TextLink label="Take it back" disabled={!!doing} onPress={() => setAsking(true)} />
      </View>
      <Sheet open={asking} title="Take the invite back?" onClose={() => setAsking(false)}>
        <Text type="lead">{`${name} can still sign up, but won't be asked to join your bench.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Take it back" busyLabel="One moment" busy={doing === 'back'} onPress={takeBack} />
        <Button kind="secondary" label="Keep it" onPress={() => setAsking(false)} />
      </Sheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  empty: { gap: 14, paddingVertical: 20 },
  heading: { paddingTop: 8 },
  card: { gap: 10 },
  press: { gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  face: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  button: { minHeight: 48 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
