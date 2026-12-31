import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { BenchGate } from '@/components/bench/bench-gate';
import { flowerOf } from '@/components/bench/flowers';
import { RenewCards } from '@/components/bench/renew-cards';
import { StandingFlower } from '@/components/bench/standing-flower';
import { CheckCard } from '@/components/day/check-card';
import { EndSheet } from '@/components/match/end-sheet';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { FreeWeek } from '@/components/sub-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Hues, type Hue } from '@/constants/theme';
import { checkState, renewals, renewBy, standing } from '@/lib/bench';
import { pauseSub } from '@/lib/bench-api';
import { useDays } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { profileOf, type Match } from '@/lib/match';
import { dayOf, monthName } from '@/lib/month';
import { report } from '@/lib/report';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { useMatchAction } from '@/lib/use-match-action';
import { useNow } from '@/lib/use-now';
import { daysOffWords } from '@/lib/days-off';
import { DAYS, weekWords } from '@/lib/week';

/** One sub on the bench: how to reach them, when they are free, and everything the school keeps about them. */
export default function OnMyBench() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BenchGate id={id}>{(match, place) => <OneSub match={match} place={place} />}</BenchGate>;
}

function OneSub({ match, place }: { match: Match; place: number }) {
  const { doing, problem, run } = useMatchAction();
  const [ending, setEnding] = useState(false);
  const largeText = useLargeText();
  const now = useNow();
  const today = dayOf(new Date(now));
  const { schoolDays } = useDays();
  const risk = (schoolDays ?? []).filter((day) => day.check && day.match_id === match.id);
  const sub = profileOf(match)!;
  const name = firstName(sub.name);
  const how = standing(match, today);
  const check = checkState(match, today);
  const off = daysOffWords(sub.days_off ?? [], today);
  const params = { id: match.id };
  const free = DAYS.find(({ value }) => sub.mornings.includes(value) || sub.afternoons.includes(value))?.value;

  async function pause() {
    const pausing = how !== 'paused';
    if (!(await run('pause', pausing ? 'pausing a sub' : 'ending a pause', () => pauseSub(match.id, pausing)))) return;
    // The flower closes or opens at the same time.
    haptics.success();
    AccessibilityInfo.announceForAccessibility(pausing ? `${name} is paused` : `${name} is back`);
  }

  const checkWords = {
    good: `${match.check?.company}. Good until ${renewBy(match.check!.finished_on!, today)}`,
    due: `Runs out soon. Renew by ${renewBy(match.check!.finished_on!, today)}`,
    ran_out: `Ran out on ${renewBy(match.check!.finished_on!, today)}`,
  }[check];

  const buttons = (
    <>
      {problem && <Problem>{problem}</Problem>}
      <View style={[styles.footer, largeText && styles.stacked]}>
        <Button
          kind={how === 'paused' ? 'primary' : 'secondary'}
          label={how === 'paused' ? 'End the pause' : 'Pause'}
          hint={how === 'paused' ? undefined : `${name} stays on your bench and does not count for any day`}
          busyLabel="One moment"
          busy={doing === 'pause'}
          style={!largeText && styles.half}
          onPress={pause}
        />
        <Button kind="secondary" danger label="Take off" hint="Asks first" disabled={!!doing} style={!largeText && styles.half} onPress={() => setEnding(true)} />
      </View>
    </>
  );

  return (
    <Screen
      gap={14}
      header={<PlainHeader back="/home" />}
      // Large words need the room, so there the buttons go at the end of the page.
      footer={!largeText && buttons}>
      <View style={styles.who}>
        <StandingFlower flower={flowerOf(place)} how={how} />
        <View style={styles.name} accessible>
          <Text type="title" style={styles.center}>
            {sub.name}
          </Text>
          <Text type="body" color="muted" style={styles.center}>
            {`On your bench since ${monthName(match.benched_at!, today)}`}
          </Text>
        </View>
        {how === 'paused' && (
          <Animated.View entering={soft(FadeIn.duration(260))} exiting={FadeOut.duration(140)} style={styles.away}>
            <Icon name="pause" size={19} color={Colors.waitInk} />
            <Text type="bodyBold" style={styles.awayWords}>
              {`Paused. ${name} doesn't count for any day, and we don't tell them.`}
            </Text>
          </Animated.View>
        )}
        {how === 'unavailable' && (
          <Animated.View entering={soft(FadeIn.duration(260))} exiting={FadeOut.duration(140)} style={styles.away}>
            <Icon name="leaf" size={19} color={Colors.waitInk} />
            <Text type="bodyBold" style={styles.awayWords}>
              {`${name} is not available right now. We can't share why. They stay on your bench.`}
            </Text>
          </Animated.View>
        )}
        {how === 'away' && (
          <Animated.View entering={soft(FadeIn.duration(260))} exiting={FadeOut.duration(140)} style={styles.away}>
            <Icon name="leaf" size={19} color={Colors.waitInk} />
            <Text type="bodyBold" style={styles.awayWords}>
              {`${name} is taking a break and doesn't count for any day. They stay on your bench.`}
            </Text>
          </Animated.View>
        )}
      </View>
      {risk.length > 0 ? <CheckCard days={risk} now={now} /> : <RenewCards why matches={renewals([match], today)} today={today} />}

      <View style={styles.actions}>
        <Action icon="chat" hue="blue" label="Message" onPress={() => router.push({ pathname: '/chat/[id]', params })} />
        {sub.phone && <Action icon="phone" hue="blue" label="Call" onPress={() => void Linking.openURL(`tel:${sub.phone}`).catch((error) => report(error, 'starting a call'))} />}
        <Action icon="order" hue="teal" label="Call order" onPress={() => router.push({ pathname: '/bench/order', params: free ? { day: free } : {} })} />
      </View>

      <Card style={styles.week}>
        {largeText ? <Text type="lead">{weekWords(sub)}</Text> : <FreeWeek week={sub} reveal={false} plain />}
        {off && (
          <View style={styles.off} accessible>
            <Icon name="calendar" size={19} color={Colors.waitInk} />
            <Text type="bodyBold" style={styles.awayWords}>
              {off}
            </Text>
          </View>
        )}
        <View style={styles.line} />
        <View style={styles.figures}>
          <Figure value={`$${sub.rate}`} label="an hour" />
          {sub.miles !== null && <Figure value={`${sub.miles} mi`} label="away" />}
        </View>
      </Card>

      <RowGroup>
        <ProfileRow first name="check" icon="shield" tint={check === 'good' ? 4 : 0} label="Background check" note={checkWords} hint="Opens it so you can renew it" onPress={() => router.push({ pathname: '/bench/[id]/check', params })} />
        <ProfileRow name="note" icon="lock" tint={3} label="Private note" note={match.bench?.note ?? 'Only you see it. Add one.'} hint="Opens it so you can change it" onPress={() => router.push({ pathname: '/bench/[id]/note', params })} />
        <ProfileRow name="profile" icon="person" tint={2} label="Full profile" note="Experience, and what we checked" onPress={() => router.push({ pathname: '/find/sub/[id]', params: { id: sub.id } })} />
      </RowGroup>
      {largeText && buttons}

      <EndSheet
        match={match}
        open={ending}
        onClose={() => setEnding(false)}
        onKeep={() => setEnding(false)}
        onEnded={() => AccessibilityInfo.announceForAccessibility(`${name} is off your bench`)}
      />
    </Screen>
  );
}

function Action({ icon, hue, label, onPress }: { icon: IconName; hue: Hue; label: string; onPress: () => void }) {
  const { bg, edge, ink } = Hues[hue];
  return (
    <Pressable onPressIn={haptics.press} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.action}>
      {({ pressed }) => (
        <>
          <View style={[styles.tile, { backgroundColor: bg }, pressed ? styles.down : { boxShadow: `0 3px 0 ${edge}` }]}>
            <Icon name={icon} size={25} color={ink} />
          </View>
          <Text type="label" style={styles.center} maxFontSizeMultiplier={1.4}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${value} ${label}`}>
      <Text type="big">{value}</Text>
      <Text type="note">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column', gap: 6 },
  half: { flex: 1 },
  who: { alignItems: 'center', gap: 10, marginTop: 2 },
  name: { alignSelf: 'stretch', gap: 1 },
  away: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 15, borderRadius: 18, backgroundColor: Colors.sunSoft },
  awayWords: { flexShrink: 1, color: Colors.waitInk },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 2 },
  action: { flex: 1, maxWidth: 112, alignItems: 'center', gap: 8 },
  tile: { width: 62, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  down: { transform: [{ translateY: 2 }] },
  week: { gap: 12 },
  off: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { height: 1.5, backgroundColor: Colors.lineSoft },
  figures: { flexDirection: 'row' },
  figure: { flex: 1, alignItems: 'center' },
});
