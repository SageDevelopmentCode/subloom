import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RestingHero } from '@/components/art/resting-scene';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { AskForCall } from '@/components/sign-up/ask-for-call';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Note } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { signUpOf, type Account, type Side } from '@/lib/account';
import { fetchDays } from '@/lib/days-api';
import { subPhase } from '@/lib/on-shift';
import { sumOwed } from '@/lib/pay';
import { fetchPay } from '@/lib/pay-api';
import { moneyWords } from '@/lib/rate';
import { report } from '@/lib/report';
import { ASKED, wasTakenOff } from '@/lib/safety';
import { useAsks } from '@/lib/use-asks';
import { useSignOut } from '@/lib/use-sign-out';

type TurnedDownProps = { side: Side; account: Account; /** Said when our team left no words of its own. */ fallback: string };

/** Our team said no, or took them off. It says why, and there is always a person to ask. */
export function TurnedDown({ side, account, fallback }: TurnedDownProps) {
  const { asks } = useAsks();
  const { leaving, leave } = useSignOut();
  const note = signUpOf(account)?.status_note;
  const off = wasTakenOff(note);
  const school = side === 'school';
  const asked = (kind: 'look_again' | 'not_me') => asks?.some((one) => one.kind === kind);
  const ask = (kind: 'look_again' | 'not_me') => router.push({ pathname: `/${side}/ask/[kind]`, params: { kind } });
  const title = off ? (school ? 'Your school is not on Subloom any more' : 'You are not on Subloom any more') : school ? 'We could not approve your school' : 'We could not approve you';
  // Our message starts with what the title already says.
  const words = (note ?? fallback).replace(/^(We took you off Subloom|We could not approve (you|your school))\.\s*/, '');
  return (
    <Screen
      gap={14}
      hero={<RestingHero />}
      footer={
        <>
          {asked('look_again') ? <Note icon="check">{`${ASKED.look_again}. We answer by email`}</Note> : <Button label="Ask us to look again" onPress={() => ask('look_again')} />}
          <AskForCall phone={account.profile.phone} />
        </>
      }>
      <Text type="title" style={styles.center}>
        {title}
      </Text>
      {!!words && (
        <Card accessible>
          <Text type="lead" selectable>
            {words}
          </Text>
        </Card>
      )}
      <StillOpen />
      {!school && !off && (asked('not_me') ? <Note icon="check">{`${ASKED.not_me}. We check it by hand`}</Note> : <TextLink icon="person" label="This is not me" onPress={() => ask('not_me')} />)}
      <View style={styles.out}>
        <TextLink label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />
        <TextLink label="Delete account" disabled={leaving} onPress={() => router.push('/settings/delete')} />
      </View>
    </Screen>
  );
}

type Left = { owed: number; at: { id: string; school: string } | null; school: boolean };

/** Money that is owed stays owed, and someone who is still with the kids has to clock out. */
function StillOpen() {
  const [left, setLeft] = useState<Left | null>(null);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([fetchPay(), fetchDays()])
        .then(([pay, days]) => {
          if (!current) return;
          const now = Date.parse(days.now);
          const at = days.offset === null ? days.days.find((day) => subPhase(day, now) === 'on') : null;
          setLeft({ owed: sumOwed(pay.days), at: at ? { id: at.id, school: at.school } : null, school: days.offset !== null });
        })
        .catch((error) => report(error, 'loading what is still owed'));
      return () => {
        current = false;
      };
    }, [])
  );
  if (!left || (left.owed === 0 && !left.at)) return null;
  const { owed, at, school } = left;
  return (
    <RowGroup>
      {at && <ProfileRow first name="at" icon="clock" tint={0} label="You are still clocked in" note={`Stay with the kids until someone at ${at.school} takes over. Then clock out`} onPress={() => router.push({ pathname: '/day/[id]', params: { id: at.id } })} />}
      {owed > 0 && <ProfileRow first={!at} name="pay" icon="cash" tint={4} label={school ? `You owe ${moneyWords(owed)}` : `Schools owe you ${moneyWords(owed)}`} note={school ? 'For days that were worked' : 'For days you worked. That does not change'} onPress={() => router.push('/pay')} />}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  out: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 28 },
});
