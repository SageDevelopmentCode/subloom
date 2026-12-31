import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Facts, type Fact } from '@/components/day/facts';
import { CallFirst, Hotline } from '@/components/safety/emergency';
import { ReportGate } from '@/components/safety/report-gate';
import { Steps } from '@/components/safety/steps';
import { Button } from '@/components/ui/button';
import { Callout, Note } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { haptics } from '@/lib/haptics';
import { owing } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { isLate, otherSide, reportSteps, type Report } from '@/lib/safety';
import { useDaysNow } from '@/lib/days';

/** What we do with a report, and by when. It opens right after sending, and again from an alert, the chat or Settings. */
export default function Reported() {
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>();
  return <ReportGate id={id}>{(one) => <OneReport one={one} sent={!!sent} />}</ReportGate>;
}

function OneReport({ one, sent }: { one: Report; sent: boolean }) {
  const now = useDaysNow(30_000);
  const { pay } = usePays();
  const closed = !!one.told_at;
  const title = closed ? 'We looked into it' : 'We got your report';
  const owed = one.owes && owing(pay?.days ?? []).some(({ match_id }) => match_id === one.match_id);

  const told = useRef(false);
  useEffect(() => {
    if (!sent || told.current) return;
    told.current = true;
    // A small tick that it arrived. Nothing more: this is not a happy moment.
    haptics.press();
    AccessibilityInfo.announceForAccessibility('We got your report.');
  }, [sent]);

  const them = otherSide(one);
  const facts: Fact[] = [
    { icon: one.pauses ? 'pause' : 'lock', tint: 2, ...them },
    ...(owed ? [{ icon: 'cash', tint: 4, title: 'You still get paid', line: `${one.name} owes you for the days you worked` } as const] : []),
  ];

  return (
    <Screen
      gap={14}
      header={<PlainHeader title={title} back="/home" />}
      footer={
        <>
          <Button label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
          {!closed && <Button kind="secondary" label="Add more details" onPress={() => router.push({ pathname: '/reported/[id]/more', params: { id: one.id } })} />}
        </>
      }>
      {!closed && isLate(one, now) && <Callout icon="clock">This takes longer than we said. We are sorry. It is still on our list.</Callout>}
      {closed && one.answer && <Callout icon="shield">{one.answer}</Callout>}
      <Steps steps={reportSteps(one, now)} />
      {one.added > 0 && <Note icon="check">{one.added === 1 ? 'We got what you added' : `We got the ${one.added} things you added`}</Note>}
      <Facts facts={facts} />
      {!closed && one.reason === 'child' && <Hotline />}
      {!closed && <CallFirst />}
      {!closed && (
        <View accessible style={styles.rest}>
          <Text type="small">We may call you to ask more.</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ rest: { alignItems: 'center' } });
