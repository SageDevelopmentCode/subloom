import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, ZoomIn, ZoomOut } from 'react-native-reanimated';

import { MatchGate } from '@/components/match/match-gate';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors, Gutter, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { emailMatch, offerTimes } from '@/lib/match-api';
import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';
import { soft } from '@/lib/soft';
import { checkVideoLink, offersLeft, videoLink, type MeetingKind } from '@/lib/steps';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { useMatchAction } from '@/lib/use-match-action';
import { useNow } from '@/lib/use-now';
import { clockWords, daysAhead, slotsOf, whenWords } from '@/lib/when';

const MOST = 3;
/** Three weeks is as far as most people know their plans. */
const DAYS_AHEAD = 21;
/** How long "Sent" stays on the button. */
const DONE = 650;

/** The school picks up to three times to offer, for an interview or a visit. */
export default function TimesScreen() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: MeetingKind }>();
  return <MatchGate id={id}>{(match) => <TimesForm match={match} kind={kind === 'visit' ? 'visit' : 'interview'} />}</MatchGate>;
}

function TimesForm({ match, kind }: { match: Match; kind: MeetingKind }) {
  const screen = useRef<ScreenHandle>(null);
  const now = useNow();
  const largeText = useLargeText();
  const { matches } = useMatches();
  const { doing, problem, run } = useMatchAction();
  const before = match[kind];
  const name = firstName(match.sub?.name);

  // Late in the evening there is nothing left today.
  const days = useMemo(() => daysAhead(now, DAYS_AHEAD).filter(({ date }) => slotsOf(date, now).length > 0), [now]);
  const [day, setDay] = useState(() => days[0].key);
  const [picked, setPicked] = useState<string[]>(() => (before?.refused_at ? [] : offersLeft(before, now)).map((time) => new Date(time).toISOString()));
  // Most schools use the same room every time.
  const [link, setLink] = useState(() => before?.link ?? matches?.find(({ interview }) => interview?.link)?.interview?.link ?? '');
  const [full, setFull] = useState(false);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const chosen = days.find(({ key }) => key === day) ?? days[0];
  const times = picked.filter((time) => Date.parse(time) > now);
  const wrongTimes = tried && times.length === 0 ? 'Pick at least one time.' : null;
  const wrongLink = tried && kind === 'interview' ? checkVideoLink(link) : null;

  function toggle(time: string) {
    Keyboard.dismiss();
    if (times.includes(time)) {
      haptics.select();
      setPicked(times.filter((other) => other !== time));
      setFull(false);
    } else if (times.length === MOST) {
      haptics.error();
      setFull(true);
      AccessibilityInfo.announceForAccessibility('Three is the most. Take one off first.');
    } else {
      haptics.select();
      setPicked([...times, time].sort());
    }
  }

  async function send() {
    setTried(true);
    const wrong = kind === 'interview' && checkVideoLink(link);
    if (wrong) return screen.current?.reveal('link', wrong);
    if (times.length === 0) return screen.current?.reveal('times', 'Pick at least one time.');
    const worked = await run('send', `offering times for the ${kind}`, async () => {
      await offerTimes(match.id, kind, times, kind === 'interview' ? videoLink(link) : undefined);
      emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about new times'));
    });
    if (!worked) return;
    haptics.success();
    setDone('Sent');
    AccessibilityInfo.announceForAccessibility('Sent');
    setTimeout(() => router.dismissTo({ pathname: '/chat/[id]', params: { id: match.id } }), DONE);
  }

  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title={kind === 'interview' ? 'Interview times' : 'Visit times'} back={{ pathname: '/chat/[id]', params: { id: match.id } }} />}
      footer={
        <>
          {times.length > 0 && (
            <View style={styles.picked}>
              {times.map((time) => (
                <Animated.View key={time} layout={LinearTransition.duration(160)} entering={soft(ZoomIn.duration(180))} exiting={ZoomOut.duration(120)}>
                  <Pressable
                    onPress={() => toggle(time)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Take off ${whenWords(time, now)}`}
                    style={({ pressed }) => [styles.pill, pressed && { opacity: 0.6 }]}>
                    <Text type="smallHeavy" maxFontSizeMultiplier={1.5}>
                      {shortWhen(new Date(time))}
                    </Text>
                    <Icon name="close" size={13} strokeWidth={3.2} color={Colors.leaf} />
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          )}
          {full && times.length === MOST && <Note icon="alert" color={Colors.waitInk}>Three is the most. Take one off first.</Note>}
          {problem && <Problem>{problem}</Problem>}
          <Button
            label={times.length === 0 ? `Send to ${name}` : `Send ${times.length === 1 ? 'this time' : `${times.length} times`} to ${name}`}
            busyLabel="Sending"
            busy={doing === 'send'}
            done={done}
            onPress={send}
          />
        </>
      }>
      <Text type="lead">
        {kind === 'interview'
          ? `Offer up to three times for a video call. ${name} taps one, and it is set for both of you.`
          : `Offer up to three times to show ${name} around. ${name} sees your address once one is set.`}
      </Text>

      {kind === 'interview' && (
        <>
          <TextField
            name="link"
            label="Video link"
            value={link}
            onChangeText={setLink}
            error={wrongLink}
            placeholder="meet.google.com/abc-defg-hij"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            textContentType="URL"
            returnKeyType="done"
            maxLength={500}
          />
          <Note icon="video">Make a meeting in Zoom, Google Meet, Teams or FaceTime, then paste its link here.</Note>
        </>
      )}

      <Field name="times" label="Day" aside={times.length > 0 ? `${times.length} of ${MOST} picked` : undefined} error={wrongTimes}>
        <ScrollView
          horizontal
          // Without this, the first tap after typing the link only closes the keyboard.
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          style={styles.strip}
          contentContainerStyle={styles.days}
          accessibilityRole="radiogroup">
          {days.map(({ key, top, number, month, spoken }) => {
            const on = key === chosen.key;
            const some = times.some((time) => days.find((one) => one.key === key)?.spoken === whenDay(time, days));
            return (
              <Pressable
                key={key}
                onPressIn={haptics.select}
                onPress={() => {
                  Keyboard.dismiss();
                  setDay(key);
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${spoken}${some ? ', has a time' : ''}`}
                accessibilityState={{ checked: on }}
                style={[styles.day, on && styles.dayOn]}>
                <Text type="smallHeavy" color={on ? 'white' : 'muted'} maxFontSizeMultiplier={1.2}>
                  {top}
                </Text>
                <Text type="big" color={on ? 'white' : 'ink'} style={styles.number} maxFontSizeMultiplier={1.2}>
                  {number}
                </Text>
                <Text type="small" color={on ? 'white' : 'muted'} maxFontSizeMultiplier={1.2}>
                  {month}
                </Text>
                {some && <View style={[styles.mark, on && styles.markOn]} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </Field>

      {slotsOf(chosen.date, now).map(({ title, times: slots }) => (
        <Field key={title} name={title} label={title}>
          <View style={styles.slots}>
            {slots.map((time) => {
              const on = times.includes(time);
              return (
                <Pressable
                  key={time}
                  onPress={() => toggle(time)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${chosen.spoken} at ${clockWords(new Date(time))}`}
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.slot, largeText && styles.wide, on && styles.slotOn, pressed && { opacity: 0.7 }]}>
                  <Text type="label" color={on ? 'white' : 'ink'} maxFontSizeMultiplier={1.4}>
                    {clockWords(new Date(time)).replace(/ .M/, '')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Field>
      ))}

    </Screen>
  );
}

/** Short enough for two in a row: "Wed 30, 9:30 AM". */
const shortWhen = (date: Date) => `${date.toLocaleDateString('en-US', { weekday: 'short' })} ${date.getDate()}, ${clockWords(date)}`;

/** The spoken name of the day a time is on. */
function whenDay(time: string, days: ReturnType<typeof daysAhead>): string | undefined {
  const date = new Date(time).toDateString();
  return days.find((one) => one.date.toDateString() === date)?.spoken;
}

const styles = StyleSheet.create({
  // To the edges of the screen, so it is clear that there is more.
  strip: { marginHorizontal: -Gutter },
  days: { gap: 9, paddingHorizontal: Gutter, paddingVertical: 2 },
  day: {
    minWidth: 62,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.tile,
    backgroundColor: Colors.white,
  },
  dayOn: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  number: { paddingTop: 4, marginBottom: -2 },
  mark: { position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.gold },
  markOn: { backgroundColor: Colors.sun },
  slots: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 7, rowGap: 9 },
  slot: {
    // Four to a row, less the three gaps.
    width: '23%',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.pill,
    backgroundColor: Colors.white,
  },
  wide: { width: '31%' },
  slotOn: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  picked: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: Colors.mint },
});
