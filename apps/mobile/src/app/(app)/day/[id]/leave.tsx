import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { call } from '@/components/day/actions';
import { DayGate } from '@/components/day/day-gate';
import { useSchool } from '@/components/day/use-school';
import { Button, TextLink } from '@/components/ui/button';
import { ChoiceTiles } from '@/components/ui/choices';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { LEAVE_HOWS } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { subPhase, type LeaveHow } from '@/lib/on-shift';
import { report } from '@/lib/report';
import { type SubDay } from '@/lib/shifts';
import { useLargeText } from '@/lib/use-large-text';

/** They have to go before the end of the day. The kids come first, then how long they can stay. */
export default function LeaveEarly() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays } = useDays();
  const now = useDaysNow();
  return (
    <DayGate list={subDays} id={id}>
      {(day) => (subPhase(day, now) === 'on' && !day.times?.leaving?.taken_at ? <Form day={day} /> : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />)}
    </DayGate>
  );
}

function Form({ day }: { day: SubDay }) {
  const { tap, skew } = useDays();
  const { phone } = useSchool(day);
  const largeText = useLargeText();
  const before = day.times?.leaving?.how ?? null;
  const [how, setHow] = useState<LeaveHow | null>(before);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function tell() {
    if (!how) return;
    haptics.press();
    setBusy(true);
    setProblem(null);
    try {
      // It is saved on the phone first, so without a connection the page of the day says what to do.
      const sending = tap({ shift: day.id, leave: { how, at: new Date(Date.now() + skew).toISOString() } });
      const slow = new Promise<void>((done) => setTimeout(done, SLOW));
      await Promise.race([sending, slow]);
      // A refusal that comes later is reported here. The day shows what is true then.
      sending.catch((error) => report(error, 'saying they have to leave early'));
      router.dismissTo({ pathname: '/day/[id]', params: { id: day.id } });
    } catch (error) {
      report(error, 'saying they have to leave early');
      haptics.error();
      setProblem(explainBriefly(error));
      setBusy(false);
    }
  }
  const thin = (
    <SlimCallout icon="shield" spoken="The school sees that you need to leave, not why. Your hours so far are saved.">
      They see that you leave, not why
    </SlimCallout>
  );
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="Need to leave?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {!largeText && thin}
          <Button label="Tell the school" busyLabel="Telling them" busy={busy} disabled={!how || how === before} onPress={tell} />
        </>
      }>
      <View style={styles.lead} accessible>
        <Text type="big">Stay with the kids until someone takes over</Text>
        <Text type="lead" color="muted">
          Your hours so far are saved, and you get paid for them.
        </Text>
      </View>
      {phone && <Button kind="secondary" label={`Call ${day.school}`} onPress={() => call(phone)} />}
      <Text type="strong" accessibilityRole="header">
        How long can you stay?
      </Text>
      <ChoiceTiles columns={2} minHeight={86} options={LEAVE_HOWS} selected={how ? [how] : []} onPress={setHow} />
      <TextLink icon="phone" label="Is someone hurt? Call 911" onPress={() => call('911')} />
      {largeText && thin}
    </Screen>
  );
}

/** Nobody in a hurry waits longer than this for a bad connection. */
const SLOW = 1500;

const styles = StyleSheet.create({ lead: { gap: 3 } });
