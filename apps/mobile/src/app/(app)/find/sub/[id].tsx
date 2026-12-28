import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Heart } from '@/components/find/heart';
import { SchoolCard } from '@/components/profile/school-card';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { explainBriefly } from '@/lib/errors';
import { useFinding, useSub } from '@/lib/finding';
import { openMatchWith, profileOf, timeLeft } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf, shortDay } from '@/lib/month';
import { firstName } from '@/lib/sub-options';

/** Everything a school may know about a sub, with the one thing to do next always in reach. */
export default function SubProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { toggleSaved, saveProblem } = useFinding();
  const { sub: found, gone, problem, look } = useSub(id);
  const { matches } = useMatches();
  const [now] = useState(() => new Date());
  const match = openMatchWith(matches ?? [], id);
  // The bench knows more than search does, such as the last name.
  const fromMatch = match && profileOf(match);
  const sub = match?.status === 'bench' ? fromMatch : (found ?? fromMatch);
  if (!sub) {
    return (
      <Screen header={<PlainHeader title={gone ? 'Not here anymore' : 'Opening'} back="/find" />}>
        {gone ? (
          <Text type="lead">This sub is not on Subloom right now.</Text>
        ) : problem ? (
          <>
            <Problem>{explainBriefly(problem)}</Problem>
            <Button kind="secondary" label="Try again" onPress={look} />
          </>
        ) : (
          <EmptyResult opacity={1} />
        )}
      </Screen>
    );
  }

  const name = firstName(sub.name);
  const chat = () => router.push({ pathname: '/chat/[id]', params: { id: match!.id } });
  const later = sub.ask_again_at && new Date(sub.ask_again_at) > now ? shortDay(new Date(sub.ask_again_at)) : null;

  return (
    <Screen
      header={
        <PlainHeader title={`Meet ${name}`} back="/find">
          <View style={styles.heart}>
            <Heart on={sub.saved} name={sub.name} onPress={() => toggleSaved(sub)} />
          </View>
        </PlainHeader>
      }
      footer={
        match?.status === 'invited' ? (
          <>
            <Callout icon="check">{`You invited ${name}. ${timeLeft(match, now.getTime())}.`}</Callout>
            <Button kind="secondary" label="See the invite" onPress={chat} />
          </>
        ) : match?.status === 'talking' ? (
          <Button label={`${name} said yes. See what is next`} onPress={chat} />
        ) : match?.status === 'bench' ? (
          <Callout icon="leaf">{`${name} is on your bench.`}</Callout>
        ) : later ? (
          <Callout icon="calendar">{`You asked ${name} not long ago. You can ask again on ${later}.`}</Callout>
        ) : (
          <Button label={`Invite ${name}`} onPress={() => router.push({ pathname: '/find/invite', params: { id } })} />
        )
      }>
      {saveProblem && <Problem>{saveProblem}</Problem>}
      <SchoolCard sub={sub} today={dayOf(now)} />
      {match?.status !== 'bench' && (
        <Note icon="shield">Our team matched their ID and searched the national offender list. You see their last name and phone once they are on your bench.</Note>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ heart: { marginVertical: -6, marginRight: -8 } });
