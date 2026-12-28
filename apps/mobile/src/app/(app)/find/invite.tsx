import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DayChips } from '@/components/find/day-chips';
import { InviteFlight } from '@/components/match/invite-flight';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors } from '@/constants/theme';
import { checkPublicWords } from '@/lib/contact';
import { explain, explainBriefly } from '@/lib/errors';
import { useFinding, useSub } from '@/lib/finding';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { firstMessage, MESSAGE_MAX, REASONS, type Reason } from '@/lib/match';
import { emailMatch, sendInvite } from '@/lib/match-api';
import { useMatches } from '@/lib/matches';
import { shiftPay } from '@/lib/rate';
import { report } from '@/lib/report';
import type { SubView } from '@/lib/school-view';
import { useSession } from '@/lib/session';
import { firstName, toggle } from '@/lib/sub-options';
import { DAYS, weekWords, type Day } from '@/lib/week';

/** Asking a sub to join the bench. Almost everything is filled in, so it can be two taps. */
export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { sub, look } = useSub(id);
  const [sent, setSent] = useState<{ match: string; emailed: boolean } | null>(null);
  if (!sub) return <Screen header={<PlainHeader title="Invite" back="/find" />} />;
  if (sent) return <Sent name={firstName(sub.name)} {...sent} />;
  return <InviteForm sub={sub} look={look} onSent={(match, emailed) => setSent({ match, emailed })} />;
}

const freeDays = ({ mornings, afternoons }: SubView) => DAYS.map(({ value }) => value).filter((day) => mornings.includes(day) || afternoons.includes(day));

type InviteFormProps = { sub: SubView; look: () => Promise<SubView | null>; onSent: (match: string, emailed: boolean) => void };

function InviteForm({ sub, look, onSent }: InviteFormProps) {
  const { account } = useSession();
  const { filters } = useFinding();
  const { refresh } = useMatches();
  const screen = useRef<ScreenHandle>(null);
  const name = firstName(sub.name);
  const free = freeDays(sub);

  // The days they were searching for, or the only day there is.
  const [days, setDays] = useState<Day[]>(() => (free.length === 1 ? free : free.filter((day) => filters.days.includes(day))));
  const [reasons, setReasons] = useState<Reason[]>(['same_day']);
  // Null until they change it, so the words can follow the days.
  const [own, setOwn] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  const { age_min: min, age_max: max, teaching_styles: styles_ = [] } = account?.school ?? {};
  const ages = min != null && max != null ? { min, max } : null;
  const message = own ?? firstMessage({ subName: sub.name, ages, styles: styles_, days });

  const { error, leave, submit } = useErrors({
    days: days.length === 0 ? 'Pick at least one day.' : null,
    reasons: reasons.length === 0 ? 'Pick at least one.' : null,
    message: checkPublicWords(message, 'Write a short hello.'),
  });

  async function send() {
    const wrong = submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      const match = await sendInvite(sub, { days, reasons, message });
      // The invite is saved now. Whatever happens to the email, the sub will see it in the app.
      let emailed = true;
      try {
        await emailMatch(match, 'invite');
      } catch (failure) {
        report(failure, 'emailing an invite');
        emailed = false;
      }
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and Chat offers to try again.
      await refresh().catch(() => {});
      onSent(match, emailed);
    } catch (failure) {
      report(failure, 'sending an invite');
      haptics.error();
      if ((failure as { hint?: string }).hint === 'sub_changed') {
        const fresh = await look();
        if (fresh) {
          setDays((now) => now.filter((day) => freeDays(fresh).includes(day)));
          setProblem(`${name} just changed their free times or rate. This shows what is true now. Look again, then send.`);
          return;
        }
      }
      setProblem(explain(failure));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Screen
      ref={screen}
      gap={22}
      header={<PlainHeader title={`Invite ${name}`} back="/find" />}
      smallPrint={
        <Text type="note" style={styles.center}>
          {name} has 5 days to answer.
        </Text>
      }
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send invite" busyLabel="Sending" busy={sending} onPress={send} />
        </>
      }>
      <Field name="days" label="Which days?" error={error('days')}>
        <Text type="note">{`${name} is ${(weekWords(sub) ?? 'free').replace('Free', 'free')}`}</Text>
        <DayChips selected={days} onChange={setDays} off={DAYS.map(({ value }) => value).filter((day) => !free.includes(day))} />
      </Field>
      <Field name="reasons" label="What for?" error={error('reasons')}>
        <ChoiceRows options={REASONS} selected={reasons} onPress={(reason) => setReasons(toggle(reasons, reason))} wrong={!!error('reasons')} />
      </Field>
      <Card style={styles.pay} accessible accessibilityLabel={`Pay: $${sub.rate} an hour, ${shiftPay(sub.rate, 7)} for a 7 hour day`}>
        <View style={styles.fill}>
          <Text type="label">Pay</Text>
          <Text type="note">{name}&apos;s own rate</Text>
        </View>
        <View style={styles.right}>
          <Text type="big" color="leaf">
            ${sub.rate} an hour
          </Text>
          <Text type="note">{shiftPay(sub.rate, 7)} for a 7-hour day</Text>
        </View>
      </Card>
      <TextField
        name="message"
        label="Your message"
        aside={MESSAGE_MAX - message.length < 60 ? `${MESSAGE_MAX - message.length} left` : 'Change it if you like'}
        value={message}
        onChangeText={setOwn}
        onBlur={() => leave('message', message)}
        error={error('message')}
        maxLength={MESSAGE_MAX}
        multiline
        scrollEnabled={false}
      />
      <Note icon="shield">{`${name} sees your school's name and city, how far it is, and this invite. Not your address or phone.`}</Note>
    </Screen>
  );
}

/** The invite is on its way: what happens now, and where to go next. */
function Sent({ name, match, emailed: first }: { name: string; match: string; emailed: boolean }) {
  const [emailed, setEmailed] = useState(first);
  const [sending, setSending] = useState(false);
  const [again, setAgain] = useState<string | null>(null);

  async function email() {
    setSending(true);
    setAgain(null);
    try {
      await emailMatch(match, 'invite');
      setEmailed(true);
      haptics.success();
    } catch (error) {
      report(error, 'emailing an invite again');
      setAgain(explainBriefly(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label="Keep looking" onPress={() => router.dismissTo('/find')} />
          <Button
            kind="secondary"
            label="See the invite"
            onPress={() => {
              router.dismissTo('/find');
              router.push({ pathname: '/chat/[id]', params: { id: match } });
            }}
          />
        </>
      }>
      <View style={styles.sent}>
        <InviteFlight />
        <View style={styles.words} accessible accessibilityLiveRegion="polite">
          <Text type="title" style={[styles.center, styles.big]}>
            Your invite is on its way
          </Text>
          <Text type="lead" color="muted" style={styles.center}>
            {emailed ? `We emailed ${name}. They have 5 days to answer, and we will email you when they do.` : `${name} will see it in the app. They have 5 days to answer.`}
          </Text>
        </View>
        {!emailed && (
          <View style={styles.email}>
            {again && <Problem>{again}</Problem>}
            <Note icon="alert" color={Colors.waitInk}>{`The email to ${name} did not go out.`}</Note>
            <TextLink label="Send the email again" busyLabel="Sending" busy={sending} onPress={email} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  pay: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  right: { alignItems: 'flex-end' },
  sent: { flexGrow: 1, justifyContent: 'center', gap: 24, paddingTop: 12 },
  words: { gap: 8 },
  big: { fontSize: 30, lineHeight: 38 },
  email: { gap: 6 },
});
