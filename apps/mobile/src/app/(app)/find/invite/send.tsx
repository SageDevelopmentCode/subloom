import { router, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Message } from '@/components/match/invite-facts';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { freeDays, useInviteDraft } from '@/lib/invite-draft';
import { dayNames, reasonWords } from '@/lib/match';
import { emailMatch, sendInvite } from '@/lib/match-api';
import { useMatches } from '@/lib/matches';
import { shiftPay } from '@/lib/rate';
import { report } from '@/lib/report';

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** Everything in the invite, before it goes. Any line opens its question again. */
export default function InviteSend() {
  const { sub, name, days, setDays, reasons, message, look, onSent } = useInviteDraft();
  const { refresh } = useMatches();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    if (busy.current) return;
    // Their free days changed, and none of the picked ones is left.
    if (days.length === 0) return router.dismissTo('/find/invite');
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
          const left = days.filter((day) => freeDays(fresh).includes(day));
          setDays(left);
          setProblem(
            left.length > 0
              ? `${name} just changed their free times or rate. This shows what is true now. Look again, then send.`
              : `${name} just changed their free times. Pick new days first.`
          );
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
    <QuestionScreen
      title="Ready to send?"
      lead={`This is what ${name} gets. Tap a line to change it.`}
      gap={16}
      problem={problem}
      label={days.length > 0 ? 'Send invite' : 'Pick new days'}
      busyLabel="Sending"
      busy={sending}
      smallPrint={
        <Text type="note" style={styles.center}>
          {name} has 5 days to answer.
        </Text>
      }
      onContinue={send}>
      <Card style={styles.card}>
        <Row icon="calendar" title={days.length > 0 ? capital(dayNames(days)) : 'No days picked'} line="When you need them" to="/find/invite" />
        <View style={styles.line} />
        <Row icon="bell" title={capital(reasonWords(reasons))} line="What for" to="/find/invite/reason" />
        <View style={styles.line} />
        <Row icon="card" title={`$${sub.rate} an hour`} line={`${name}'s own rate. ${shiftPay(sub.rate, 7)} for a 7-hour day`} />
        <View style={styles.line} />
        <Pressable
          onPressIn={haptics.press}
          onPress={() => router.dismissTo('/find/invite/message')}
          accessibilityRole="button"
          accessibilityLabel={`Your message: ${message}`}
          accessibilityHint="Opens it so you can change it"
          style={({ pressed }) => [styles.message, pressed && styles.pressed]}>
          <Message from="Your message">{message}</Message>
          <View style={styles.pencil}>
            <Pencil />
          </View>
        </Pressable>
      </Card>
      <Note icon="shield">{`${name} sees your school's name and city, how far it is, and this invite. Not your address or phone.`}</Note>
    </QuestionScreen>
  );
}

const Pencil = () => <Icon name="pencil" size={16} strokeWidth={2.4} color={Colors.leafBright} />;

/** One answer. Without `to` it is only there to read. */
function Row({ icon, title, line, to }: { icon: IconName; title: string; line: string; to?: Href }) {
  const content = (
    <>
      <View style={styles.badge}>
        <Icon name={icon} size={22} color={Colors.leaf} />
      </View>
      <View style={styles.fill}>
        <Text type="strong">{title}</Text>
        <Text type="body" color="muted">
          {line}
        </Text>
      </View>
      {to && <Pencil />}
    </>
  );
  if (!to) {
    return (
      <View accessible accessibilityLabel={`${title}. ${line}`} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.dismissTo(to)}
      accessibilityRole="button"
      accessibilityLabel={`${line}: ${title}`}
      accessibilityHint="Opens it so you can change it"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  card: { paddingVertical: 6, paddingHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 18 },
  pressed: { backgroundColor: Colors.selected },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.selected },
  line: { height: 1.5, marginHorizontal: 10, backgroundColor: Colors.lineSoft },
  message: { padding: 10, borderRadius: 18 },
  pencil: { position: 'absolute', top: 24, right: 24 },
});
