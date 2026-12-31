import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Aster, Poppy, Sunflower } from '@/components/art/step-marks';
import { HireStepCard, HowTo } from '@/components/match/hire-step';
import { MatchGate } from '@/components/match/match-gate';
import { Button, TextLink } from '@/components/ui/button';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { HireStep, Match } from '@/lib/match';
import { emailMatch, endMatch, joinBench, setHireStep } from '@/lib/match-api';
import { shiftPay } from '@/lib/rate';
import { report } from '@/lib/report';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { addToDraft } from '@/lib/use-chat';
import { useMatchAction } from '@/lib/use-match-action';
import { dateWords } from '@/lib/when';

/** The Texas Education Agency explains the list here and links to the search. */
const REGISTRY = 'https://tea.texas.gov/texas-educators/investigations/do-not-hire-registry';
const I9 = 'https://www.uscis.gov/i-9';
const W4 = 'https://www.irs.gov/forms-pubs/about-form-w-4';

const ORDER: readonly HireStep[] = ['list', 'papers', 'pay'];
const FLOWERS = { list: Sunflower, papers: Aster, pay: Poppy };

/** The last things a school does before someone joins its bench. Each one is saved, so they can come back. */
export default function HireScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MatchGate id={id}>{(match) => <HireList match={match} />}</MatchGate>;
}

/** Someone who knows hiring rules in Texas should read the words here before release. */
function HireList({ match }: { match: Match }) {
  const screen = useRef<ScreenHandle>(null);
  const { doing, problem, run } = useMatchAction();
  const name = firstName(match.sub?.name);
  const back = { pathname: '/chat/[id]', params: { id: match.id } } as const;

  const isDone = (step: HireStep) => match.hire?.[step] ?? false;
  const left = ORDER.filter((step) => !isDone(step));
  // The first one that is not done is open, unless they tapped another.
  const [tapped, setTapped] = useState<HireStep | 'none' | null>(null);
  const open = tapped ?? left[0];
  const [justDone, setJustDone] = useState<HireStep | null>(null);
  // They saw the name on the list, and it may not be the same person.
  const [found, setFound] = useState(false);
  const [ending, setEnding] = useState(false);

  async function save(step: HireStep, value: boolean) {
    const worked = await run(step, 'saving a hiring step', () => setHireStep(match.id, step, value));
    if (!worked) return;
    setFound(false);
    setTapped(value ? null : step);
    setJustDone(value ? step : null);
    if (!value) return;
    haptics.success();
    screen.current?.scrollToTop();
    AccessibilityInfo.announceForAccessibility(`Saved. ${ORDER.length - left.length + 1} of ${ORDER.length} done`);
  }

  async function join() {
    const worked = await run('join', 'adding someone to the bench', async () => {
      await joinBench(match.id);
      emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about the bench'));
    });
    if (worked) router.replace({ pathname: '/chat/[id]/bench', params: { id: match.id } });
  }

  async function end() {
    if (!(await run('end', 'ending a chat', () => endMatch(match.id)))) return;
    setEnding(false);
    router.dismissTo(back);
  }

  const visit = (link: string, place: string) => void Linking.openURL(link).catch((error) => report(error, place));
  function ask(words: string) {
    addToDraft(match.id, words);
    router.dismissTo(back);
  }

  /** The button that finishes a step, or the one that takes it back. */
  const answer = (step: HireStep, label: string): ReactNode =>
    isDone(step) ? (
      <Button kind="secondary" label="This is not done after all" busyLabel="Saving" busy={doing === step} onPress={() => save(step, false)} />
    ) : (
      <Button label={label} busyLabel="Saving" busy={doing === step} disabled={!!doing && doing !== step} onPress={() => save(step, true)} />
    );

  const steps: Record<HireStep, { title: string; done: string; body: ReactNode }> = {
    list: {
      title: 'Look at the state Do Not Hire list',
      done: 'Not on the Do Not Hire list',
      body: found ? (
        <>
          <Callout icon="alert">{`Two people can share a name. Check the details, or ask ${name}, before you decide.`}</Callout>
          <Text type="lead">{`If it is ${name}, stop here. The list is for people who can't work in schools.`}</Text>
          <Button kind="secondary" label="It is someone else" busyLabel="Saving" busy={doing === 'list'} onPress={() => save('list', true)} />
          <Button kind="secondary" label={`It is ${name}`} disabled={!!doing} onPress={() => setEnding(true)} />
          <TextLink label="Go back" onPress={() => setFound(false)} />
        </>
      ) : (
        <>
          <Text type="body" color="muted">
            It names people who can&apos;t work in schools. It is free and takes a minute.
          </Text>
          <HowTo steps={['Open the list and start a search.', `Look for ${name}'s full name, the one on the background check.`, 'Come back and tell us what you found.']} />
          <Button kind="secondary" label="Open the state list" onPress={() => visit(REGISTRY, 'opening the state list')} />
          {answer('list', `${name} is not on it`)}
          {!isDone('list') && <TextLink label={`I found ${name}'s name`} disabled={!!doing} onPress={() => setFound(true)} />}
        </>
      ),
    },
    papers: {
      title: 'Fill in the work papers',
      done: 'The work papers are done',
      body: (
        <>
          <HowTo steps={[`${name} fills in two forms: the I-9 and the W-4.`, `${name} shows you their ID in person. The I-9 says which ones count.`, 'Keep the forms at your school. We never need a copy.']} />
          <View style={styles.links}>
            <TextLink icon="globe" label="Get the I-9" onPress={() => visit(I9, 'opening the I-9')} />
            <TextLink icon="globe" label="Get the W-4" onPress={() => visit(W4, 'opening the W-4')} />
          </View>
          {answer('papers', 'The papers are done')}
        </>
      ),
    },
    pay: {
      title: 'Agree on pay',
      done: `You agreed on $${match.rate} an hour`,
      body: (
        <>
          <View style={styles.pay} accessible>
            <Text type="big" color="leaf" style={styles.rate}>
              ${match.rate} an hour
            </Text>
            <Text type="lead" color="muted">{`${shiftPay(match.rate, 7)} for a 7-hour day`}</Text>
          </View>
          <Text type="body" color="muted" style={styles.center}>{`This is the rate in ${match.known ? `${name}'s profile` : match.asked ? 'their request' : 'your invite'}. Make sure you and ${name} both expect it.`}</Text>
          <TextLink icon="chat" label="Talk about it in the chat" onPress={() => ask(`Before we finish: is $${match.rate} an hour still right for you?`)} />
          {answer('pay', `We agreed on $${match.rate} an hour`)}
        </>
      ),
    },
  };

  return (
    <Screen
      ref={screen}
      gap={13}
      header={<PlainHeader title="Almost there" back={back} />}
      footer={
        left.length === 0 || problem ? (
          <>
            {problem && !ending && <Problem>{problem}</Problem>}
            {left.length === 0 && (
              <Animated.View entering={soft(FadeInDown.delay(260).duration(260))}>
                <Button label={`Add ${name} to my bench`} busyLabel="One moment" busy={doing === 'join'} disabled={!!doing && doing !== 'join'} onPress={join} />
              </Animated.View>
            )}
          </>
        ) : undefined
      }>
      <View style={styles.intro}>
        <Text type="lead">
          {left.length === 0 ? `That is everything. ${name} can join your bench now.` : `Three last things before ${name} can sub for you. You can stop and come back.`}
        </Text>
        <Text type="label" color="leaf" accessibilityLiveRegion="polite">{`${ORDER.length - left.length} of ${ORDER.length} done`}</Text>
      </View>
      {ORDER.map((step, i) => (
        <HireStepCard
          key={step}
          number={i + 1}
          title={steps[step].title}
          done={isDone(step) ? steps[step].done : null}
          flower={FLOWERS[step]}
          opening={justDone === step}
          open={open === step}
          onPress={() => {
            setFound(false);
            setTapped(open === step ? 'none' : step);
          }}>
          {steps[step].body}
        </HireStepCard>
      ))}
      {match.check?.finished_on && <Note icon="shield" color={Colors.leaf}>{`${match.check.company} finished the background check on ${dateWords(match.check.finished_on)}.`}</Note>}

      <Sheet open={ending} title={`End the chat with ${name}?`} onClose={() => setEnding(false)}>
        <Text type="lead">{`${name} will see that you stopped, and nobody can write here anymore. We don't tell ${name} why, and we don't save what you found.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="End the chat" busyLabel="One moment" busy={doing === 'end'} onPress={end} />
        <Button kind="secondary" label="Keep going" onPress={() => setEnding(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  intro: { gap: 6, paddingBottom: 3 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 },
  pay: { alignItems: 'center', gap: 2 },
  rate: { fontSize: 28, lineHeight: 36 },
});
