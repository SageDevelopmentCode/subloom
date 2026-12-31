import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { MatchGate } from '@/components/match/match-gate';
import { CallFirst, Hotline } from '@/components/safety/emergency';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { ChoiceChips, ChoiceTiles } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly, isOffline } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { isOpen, otherName } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { newId } from '@/lib/new-id';
import { report } from '@/lib/report';
import { beforeSending, OTHER_PROBLEMS, WORDS_MAX, WORRIES, type ReportReason } from '@/lib/safety';
import { sendReport } from '@/lib/safety-api';
import { clearDraft, useDraft } from '@/lib/school-draft';
import { dayInside, todayAt } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';

/** Tells our team about the other side, from a chat or from a day (`shift`). They never hear about it. */
export default function ReportScreen() {
  const { id, shift } = useLocalSearchParams<{ id: string; shift?: string }>();
  const { matches } = useMatches();
  const { schoolDays, subDays } = useDays();
  // Someone who is paused has no chats, and can still tell us about a day.
  const day = !matches?.some((match) => match.id === id) && [...(schoolDays ?? []), ...(subDays ?? [])].find((one) => one.id === shift);
  if (day) {
    const sub = 'teacher' in day;
    return <ReportForm other={{ id, name: sub ? firstName(day.lost?.name ?? day.name ?? 'the sub') : day.school, sub, open: false, bench: false }} shift={shift} />;
  }
  return (
    <MatchGate id={id}>
      {(match) => <ReportForm other={{ id, name: match.sub ? firstName(match.sub.name) : otherName(match), sub: !!match.sub, open: isOpen(match), bench: match.status === 'bench' }} shift={shift} />}
    </MatchGate>
  );
}

type Other = { id: string; name: string; /** They are a sub. If not, they are a school. */ sub: boolean; open: boolean; bench: boolean };

type Draft = { id: string; reason: ReportReason | null; danger: boolean; note: string; andEnd: boolean };

function ReportForm({ other, shift }: { other: Other; shift?: string }) {
  const screen = useRef<ScreenHandle>(null);
  const { refresh } = useMatches();
  const { schoolDays, subDays } = useDays();
  const now = useDaysNow(30_000);
  // Everything stays on this phone until we have it. The id too, so a second try is never a second report.
  const about = `safety:report:${other.id}` as const;
  const [draft, change] = useDraft<Draft>(about, { id: newId(), reason: null, danger: false, note: '', andEnd: false });
  const { reason, danger, note, andEnd } = draft;
  // It was open when they came here. Ending it is part of what this sends.
  const [canEnd] = useState(other.open);
  const [onBench] = useState(other.bench);
  const [missing, setMissing] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  const { name } = other;
  const all = [...(schoolDays ?? []), ...(subDays ?? [])];
  const day = all.find((one) => one.id === shift);
  const met = all.some((one) => one.match_id === other.id && one.status === 'booked' && (Date.parse(one.starts_at) <= now || !!one.times?.in_at) && one.times?.state !== 'missed');
  const serious = WORRIES.some(({ value }) => value === reason);
  const next = beforeSending({ reason, danger, name, met });
  const back: Href = shift ? { pathname: '/day/[id]', params: { id: shift } } : { pathname: '/chat/[id]', params: { id: other.id } };

  function pick(value: ReportReason) {
    setMissing(false);
    // Only asked about something that is about safety.
    change({ reason: value, danger: WORRIES.some((one) => one.value === value) && danger });
  }

  async function send() {
    if (!reason) {
      setMissing(true);
      haptics.error();
      screen.current?.reveal('reason', 'Pick what happened.');
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      await sendReport({ id: draft.id, match: other.id, shift, reason, danger, note, andEnd: canEnd && andEnd });
      clearDraft(about);
      // It is there. A list that could not be read again only means the next page loads for a moment.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      await refresh().catch(() => {});
      router.replace({ pathname: '/reported/[id]', params: { id: draft.id, sent: '1' } });
    } catch (error) {
      report(error, 'sending a report');
      haptics.error();
      setProblem(isOffline(error) ? 'No connection, so this is not sent yet. It is saved on this phone.' : explainBriefly(error));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Screen
      ref={screen}
      gap={16}
      header={<PlainHeader title="What happened?" back={back} />}
      smallPrint={
        reason ? (
          <SlimCallout icon="shield" end={next.end} spoken={[next.line, next.end].filter(Boolean).join('. ')}>
            {next.line}
          </SlimCallout>
        ) : undefined
      }
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={problem ? 'Send it again' : 'Send to our team'} busyLabel="Sending" busy={sending} onPress={send} />
        </>
      }>
      <CallFirst />
      <View accessible>
        <Text type="lead">{`We do not tell ${name} it was you.`}</Text>
        {day && <Text type="body" color="muted">{`About ${dayInside(day.day, todayAt(now, day.offset))}`}</Text>}
      </View>
      <Field name="reason" error={missing && !reason ? 'Pick what happened.' : null}>
        <View style={styles.reasons}>
          <ChoiceTiles options={WORRIES} selected={serious ? [reason as (typeof WORRIES)[number]['value']] : []} columns={2} minHeight={88} wrong={missing && !reason} onPress={pick} />
          <ChoiceChips options={OTHER_PROBLEMS} selected={serious ? null : (reason as (typeof OTHER_PROBLEMS)[number]['value'] | null)} wrong={missing && !reason} onPress={pick} />
        </View>
      </Field>
      {reason === 'child' && <Hotline />}
      {serious && reason !== 'child' && (
        <Animated.View entering={soft(FadeInDown.duration(200))}>
          <CheckRow label="Someone is in danger now" checked={danger} onPress={() => change({ danger: !danger })} />
        </Animated.View>
      )}
      <TextField name="note" label="Tell us what you saw" aside="Optional" value={note} onChangeText={(words) => change({ note: words })} multiline maxLength={WORDS_MAX} placeholder="A few words help. You can add more later." />
      {canEnd && (
        <View style={styles.end}>
          <CheckRow label={!onBench ? 'End this chat too' : other.sub ? `Take ${name} off my bench too` : 'Leave this bench too'} checked={andEnd} onPress={() => change({ andEnd: !andEnd })} />
          {andEnd && onBench && (
            <Text type="note" style={styles.what}>
              {other.sub ? `${name} sees it, and booked days are asked for again.` : 'The school sees it, and your booked days there are off.'}
            </Text>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  reasons: { gap: 14 },
  end: { gap: 6 },
  what: { paddingHorizontal: 4 },
});
