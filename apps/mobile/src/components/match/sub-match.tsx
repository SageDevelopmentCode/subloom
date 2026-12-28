import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { SchoolScene } from '@/components/art/school-scene';
import { InviteFacts, Message } from '@/components/match/invite-facts';
import { BackButton, Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout, Problem } from '@/components/ui/notice';
import { Hero, PlainHeader, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, Tints } from '@/constants/theme';
import { timeLeft, whereItStands, type Match, type SchoolView } from '@/lib/match';
import { answerInvite, emailMatch } from '@/lib/match-api';
import { report } from '@/lib/report';
import { TEACHING_STYLES } from '@/lib/school-options';
import { inLine, labelsOf } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { useMatchAction } from '@/lib/use-match-action';

type SubMatchProps = { match: Match; school: SchoolView };

/** What the sub sees: an invite to answer, and what became of it after a no. A yes opens the chat. */
export function SubMatch({ match, school }: SubMatchProps) {
  return match.status === 'invited' ? <Invite match={match} school={school} /> : <Closed match={match} school={school} />;
}

/** "Austin · 4 miles away" */
function placeWords({ city, miles }: SchoolView): string {
  return [city, miles !== null && `about ${miles} ${miles === 1 ? 'mile' : 'miles'} away`].filter(Boolean).join(' · ');
}

/** "Ages 4 to 11 · 21 to 40 kids · Projects" */
function aboutWords({ age_min, age_max, kid_count, teaching_styles }: SchoolView): string {
  const styles = labelsOf(TEACHING_STYLES, teaching_styles.filter((one) => one !== 'other'));
  return [
    age_min !== null && age_max !== null && `Ages ${age_min} to ${age_max}`,
    kid_count && `${kid_count.replace('-', ' to ').replace('41+', 'more than 40')} kids`,
    styles.length > 0 && inLine(styles),
  ]
    .filter(Boolean)
    .join(' · ');
}

const AFTER_YES: { icon: IconName; title: string; line: string }[] = [
  { icon: 'video', title: 'Interview by video', line: 'You pick a time that works for you' },
  { icon: 'shield', title: 'Background check', line: 'The school runs it and pays for it' },
  { icon: 'school', title: 'A visit', line: 'You see the school before you decide' },
];

/** The two know each other already, so they don't have to meet first. */
const AFTER_YES_KNOWN: typeof AFTER_YES = [
  { icon: 'shield', title: 'Background check', line: 'The school runs it and pays for it' },
  { icon: 'paper', title: 'The work papers', line: 'You fill them in with the school' },
];

function Invite({ match, school }: SubMatchProps) {
  const { doing, problem, run } = useMatchAction();
  const largeText = useLargeText();
  const [asking, setAsking] = useState(false);
  const [now] = useState(() => Date.now());

  const answerBy = (
    <Text type="note" style={styles.center}>
      {timeLeft(match, now)}. A no never hurts your profile.
    </Text>
  );

  async function answer(yes: boolean) {
    const worked = await run(yes ? 'yes' : 'no', 'answering an invite', async () => {
      await answerInvite(match.id, yes);
      // The answer is saved. The school also sees it in the app.
      emailMatch(match.id, 'answer').catch((error) => report(error, 'emailing an answer'));
    });
    if (!worked) return;
    setAsking(false);
    AccessibilityInfo.announceForAccessibility(yes ? `You said yes to ${school.name}` : 'Your answer is sent');
  }

  return (
    <Screen
      gap={18}
      hero={
        <Hero scene={SchoolScene} ratio={362 / 212} height={150}>
          <View style={styles.back}>
            <BackButton fallback="/chat" />
          </View>
        </Hero>
      }
      // Large words need the room, so there it goes at the end of the page.
      smallPrint={!largeText && answerBy}
      footer={
        <>
          {problem && !asking && <Problem>{problem}</Problem>}
          <View style={styles.answers}>
            <Button kind="secondary" label="Not now" style={styles.no} disabled={!!doing} onPress={() => setAsking(true)} />
            <Button label="Say yes" busyLabel="One moment" busy={doing === 'yes'} style={styles.yes} onPress={() => answer(true)} />
          </View>
        </>
      }>
      <View style={styles.words}>
        <Text type="title" style={[styles.center, styles.big]}>
          Join our bench?
        </Text>
        <Text type="strong" style={styles.center}>
          {school.name}
        </Text>
        <Text type="body" color="muted" style={styles.center}>
          {placeWords(school)}
        </Text>
        <Text type="body" color="muted" style={styles.center}>
          {aboutWords(school)}
        </Text>
      </View>
      <Card style={styles.card}>
        <InviteFacts match={match} />
        {/* An invite by email has no message of its own, so nothing is put in their mouth. */}
        {match.known ? (
          <Text type="body">{`${school.person} knows you already, so there is no interview or visit.`}</Text>
        ) : (
          <Message from={`${school.person} wrote`}>{match.message}</Message>
        )}
      </Card>
      <Card style={styles.card}>
        <Text type="strong">If you say yes</Text>
        {(match.known ? AFTER_YES_KNOWN : AFTER_YES).map(({ icon, title, line }, i) => (
          <View key={title} style={styles.step} accessible>
            <View style={[styles.badge, { backgroundColor: Tints[i + 2].bg }]}>
              <Icon name={icon} size={21} color={Tints[i + 2].ink} />
            </View>
            <View style={styles.fill}>
              <Text type="bodyBold">{title}</Text>
              <Text type="body" color="muted">
                {line}
              </Text>
            </View>
          </View>
        ))}
        <Text type="body" color="muted">
          {`The school sees where you worked, but not your ${match.known ? '' : 'last name, '}number or address yet. They hire and pay you, and you can stop at any step.`}
        </Text>
      </Card>
      {largeText && answerBy}

      <Sheet open={asking} title="Not now?" onClose={() => setAsking(false)}>
        <Text type="lead">{`We tell ${school.name} kindly. They can ask you again in 30 days.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Send my answer" busyLabel="Sending" busy={doing === 'no'} onPress={() => answer(false)} />
        <Button kind="secondary" label="Keep thinking" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

function Closed({ match, school }: SubMatchProps) {
  const [now] = useState(() => Date.now());
  return (
    <Screen gap={18} header={<PlainHeader title={school.name} back="/chat" />} footer={<Button kind="secondary" label="Back to my profile" onPress={() => router.dismissTo('/home')} />}>
      <Callout icon="leaf">
        {match.status === 'declined' ? 'You said not now, and that is fine. Other schools can still find you.' : `${whereItStands(match, now)}. Other schools can still find you.`}
      </Callout>
      <Card style={styles.card}>
        <InviteFacts match={match} />
        {/* An invite by email has no message of its own, so nothing is put in their mouth. */}
        {match.known ? (
          <Text type="body">{`${school.person} knows you already, so there is no interview or visit.`}</Text>
        ) : (
          <Message from={`${school.person} wrote`}>{match.message}</Message>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  back: { paddingTop: 6, paddingHorizontal: Gutter },
  words: { gap: 2 },
  big: { fontSize: 32, lineHeight: 40 },
  card: { gap: 15 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  answers: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  no: { flex: 1, minHeight: 54, borderColor: Colors.secondaryLine },
  yes: { flex: 1.6 },
});
