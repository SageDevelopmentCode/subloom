import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RequestAnswer } from '@/components/bench/request-answer';
import { Heart } from '@/components/find/heart';
import { SubHero, SubPage } from '@/components/profile/sub-page';
import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { useFinding, useSub } from '@/lib/finding';
import { openMatchWith, profileOf, timeLeft } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { dayOf, shortDay } from '@/lib/month';
import { isWaiting } from '@/lib/schools';
import { firstName } from '@/lib/sub-options';

/** Everything a school may know about a sub, with the one thing to do next always in reach. */
export default function SubProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { toggleSaved, saveProblem } = useFinding();
  const { sub: found, gone, problem, look } = useSub(id);
  const { matches, requests } = useMatches();
  const [now] = useState(() => new Date());
  /** They just said no to a request. It is gone from the list then, so this is what tells them it went out. */
  const [declined, setDeclined] = useState(false);
  const match = openMatchWith(matches ?? [], id);
  // The bench knows more than search does, such as the last name.
  const fromMatch = match && profileOf(match);
  // A yes opens the names of past places. What search found may be from before that.
  const request = requests.find((one) => one.sub?.id === id && isWaiting(one, now.getTime()));
  const sub = match?.status === 'bench' ? fromMatch : found && fromMatch ? { ...found, places: fromMatch.places } : (found ?? fromMatch ?? request?.sub);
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
      hero={<SubHero name={sub.name} />}
      bar={{
        title: sub.name,
        back: '/find',
        buttons: (
          <View style={styles.heart}>
            <Heart on={sub.saved} name={sub.name} onPress={() => toggleSaved(sub)} />
          </View>
        ),
      }}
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
        ) : request ? (
          <RequestAnswer request={request} name={name} rate={sub.rate} now={now.getTime()} onDeclined={() => setDeclined(true)} />
        ) : declined ? (
          <>
            <Callout icon="check">{`Your answer is on its way to ${name}.`}</Callout>
            <Button kind="secondary" label="Back to my bench" onPress={() => router.dismissTo('/home')} />
          </>
        ) : sub.paused ? (
          <Callout icon="pause">{`${name} is taking a break. You can invite them when they are back.`}</Callout>
        ) : later ? (
          <Callout icon="calendar">{`You asked ${name} not long ago. You can ask again on ${later}.`}</Callout>
        ) : (
          <Button label={`Invite ${name}`} onPress={() => router.push({ pathname: '/find/invite', params: { id } })} />
        )
      }>
      {saveProblem && <Problem>{saveProblem}</Problem>}
      <SubPage sub={sub} today={dayOf(now)} />
      {match?.status !== 'bench' && (
        <Note icon="shield">Our team matched their ID and searched the national offender list. You see where they worked once they say yes, and their last name and phone once they are on your bench.</Note>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The same shape as the back button across from it.
  heart: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 23,
    backgroundColor: Colors.white,
    boxShadow: `0 2px 0 ${Colors.line}`,
  },
});
