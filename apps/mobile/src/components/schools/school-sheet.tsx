import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { InviteFlight } from '@/components/match/invite-flight';
import { DaySpots } from '@/components/schools/day-spots';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout, Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { timeLeft } from '@/lib/match';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { shortDay } from '@/lib/month';
import { shiftPay } from '@/lib/rate';
import { report } from '@/lib/report';
import { aboutWords, needsWords, placeWords, REQUESTS_MAX, type AskState, type SchoolCard } from '@/lib/schools';
import { askSchool, emailRequest, pauseMe, takeBackRequest } from '@/lib/schools-api';
import { useSession } from '@/lib/session';
import { useMatchAction } from '@/lib/use-match-action';
import { daysWords, type Week } from '@/lib/week';

type SchoolSheetProps = {
  /** Null keeps it closed. */
  school: SchoolCard | null;
  state: AskState | null;
  week: Week;
  rate: number;
  paused: boolean;
  /** How many requests are waiting for an answer. */
  waiting: number;
  now: number;
  onClose: () => void;
  onAsked: (school: string) => void;
};

/** The first request this phone sends gets the bee. After that a few petals say enough. */
const FIRST = 'first-request';
/** Long enough to see the check on the button. */
const CHECK = 620;

/** One school, and the one thing to do about it. */
export function SchoolSheet({ school, onClose, ...rest }: SchoolSheetProps) {
  // It stays readable while the sheet slides away.
  const [last, setLast] = useState(school);
  if (school && school !== last) setLast(school);
  const [sent, setSent] = useState(false);
  const shown = school ?? last;
  return (
    <Sheet open={!!school} title={sent ? 'Your request is on its way' : (shown?.name ?? '')} onClose={onClose} onClosed={() => setSent(false)}>
      {shown && (sent ? <Sent name={shown.name} onClose={onClose} /> : <About key={shown.id} school={shown} onClose={onClose} onFirst={() => setSent(true)} {...rest} />)}
    </Sheet>
  );
}

function Sent({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <>
      <InviteFlight />
      <Text type="lead" accessibilityLiveRegion="polite">
        {`${name} has 7 days to answer. We will email you when they do.`}
      </Text>
      <Button label="Keep looking" onPress={onClose} />
    </>
  );
}

type AboutProps = Omit<SchoolSheetProps, 'school'> & { school: SchoolCard; onFirst: () => void };

function About({ school, state, week, rate, paused, waiting, now, onClose, onAsked, onFirst }: AboutProps) {
  const { account, refresh } = useSession();
  const { doing, problem, run } = useMatchAction();
  const { height } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const userId = account?.profile.id ?? '';
  // What it was when they tapped, so the words don't change under the check.
  const [asked, setAsked] = useState<AskState | null>(null);
  const now_ = asked ?? state;

  async function ask() {
    if (!state) return;
    const before = state;
    setAsked(before);
    const worked = await run('ask', 'asking to join a bench', async () => {
      const request = await askSchool(school.id, rate);
      // It is saved. The school also sees it in the app.
      emailRequest(request, 'request').catch((error) => report(error, 'emailing a request to join'));
    });
    if (!worked) return setAsked(null);
    if (!seenMoments(userId).includes(FIRST)) {
      markMomentsSeen(userId, [{ key: FIRST }]);
      onAsked('');
      return onFirst();
    }
    setDone(true);
    haptics.success();
    AccessibilityInfo.announceForAccessibility(`You asked ${school.name}. They have 7 days to answer.`);
    setTimeout(() => {
      onAsked(school.id);
      onClose();
    }, CHECK);
  }

  async function takeBack(request: string) {
    if (!(await run('back', 'taking a request back', () => takeBackRequest(request)))) return;
    AccessibilityInfo.announceForAccessibility('You took your request back');
    onClose();
  }

  async function comeBack() {
    await run('unpause', 'ending their pause', async () => {
      await pauseMe(false);
      await refresh();
    });
  }

  const full = waiting >= REQUESTS_MAX;
  return (
    <>
      <ScrollView style={[styles.scroll, { maxHeight: height * 0.56 }]} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.words}>
          <Text type="lead" color="muted">
            {placeWords(school)}
          </Text>
          <Text type="lead" color="muted">
            {aboutWords(school)}
          </Text>
        </View>
        {now_?.kind === 'ask' && (
          <>
            <Card style={styles.facts}>
              <DaySpots needs={school.needs} week={week} size={36} />
              <Fact icon="calendar" title={`You would cover ${daysWords(now_.days)}`} line={now_.days.length < school.needs.length ? needsWords(school.needs) : 'Every day they are looking for'} />
              <Fact icon="card" title={`$${rate} an hour`} line={`${shiftPay(rate, 7)} for a 7-hour day`} />
            </Card>
            <Text type="body" color="muted">
              They see your profile, but not your last name, number or address. If they say yes, you talk by video first.
            </Text>
          </>
        )}
        {now_?.kind === 'asked' && <Callout icon="send">{`You asked on ${shortDay(new Date(now_.request.created_at))}, for ${daysWords(now_.request.days)}. ${timeLeft(now_.request, now)}.`}</Callout>}
        {now_?.kind === 'later' && (
          <Callout icon="leaf">
            {`${now_.why === 'no' ? `${school.name} is not adding subs right now.` : now_.why === 'silence' ? `${school.name} did not answer this time.` : 'You were in touch not long ago.'} You can ask again on ${shortDay(new Date(now_.on))}.`}
          </Callout>
        )}
        {now_?.kind === 'no_days' && (
          <>
            <DaySpots needs={school.needs} week={week} size={36} />
            <Text type="lead">{`${needsWords(school.needs)}. You are not free then.`}</Text>
          </>
        )}
      </ScrollView>
      {problem && <Problem>{problem}</Problem>}
      {now_?.kind === 'ask' &&
        (paused ? (
          <>
            <Callout icon="pause">Your profile is paused, so you can look but not ask.</Callout>
            <Button label="End the pause" busyLabel="One moment" busy={doing === 'unpause'} onPress={comeBack} />
          </>
        ) : full && !done && doing !== 'ask' ? (
          <Callout icon="clock">{`You have ${REQUESTS_MAX} requests waiting, which is the most. Wait for an answer, or take one back.`}</Callout>
        ) : (
          <Button label="Ask to join" busyLabel="Asking" busy={doing === 'ask'} done={done ? 'Asked' : null} onPress={ask} />
        ))}
      {now_?.kind === 'asked' && (
        <>
          <Button kind="secondary" label="Take it back" hint="You can ask them once more after that" busyLabel="One moment" busy={doing === 'back'} onPress={() => takeBack(now_.request.id)} />
          <Text type="note" style={styles.center}>
            You can ask them once more after that.
          </Text>
        </>
      )}
      {now_?.kind === 'later' && <Button kind="secondary" label="Got it" onPress={onClose} />}
      {now_?.kind === 'no_days' && (
        <Button
          kind="secondary"
          label="Change my free times"
          onPress={() => {
            onClose();
            router.push('/profile/free');
          }}
        />
      )}
    </>
  );
}

function Fact({ icon, title, line }: { icon: IconName; title: string; line: string }) {
  return (
    <View style={styles.fact} accessible>
      <View style={styles.badge}>
        <Icon name={icon} size={22} color={Colors.leaf} />
      </View>
      <View style={styles.fill}>
        <Text type="strong">{title}</Text>
        <Text type="body" color="muted">
          {line}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  body: { gap: 14, paddingBottom: 4 },
  words: { gap: 1 },
  // Close to the name above it. On the words themselves it would cut their tops off.
  scroll: { marginTop: -8 },
  facts: { gap: 14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.selected },
});
