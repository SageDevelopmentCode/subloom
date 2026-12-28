import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { BenchGate } from '@/components/bench/bench-gate';
import { flowerOf } from '@/components/bench/flowers';
import { Watering } from '@/components/bench/watering';
import { CheckFields, useCheckAnswers } from '@/components/match/check-fields';
import { notice, steps } from '@/components/match/school-check';
import { StepRows } from '@/components/match/step-rows';
import { Button, TextLink } from '@/components/ui/button';
import { Callout, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { checkState, renewBy } from '@/lib/bench';
import type { Match } from '@/lib/match';
import { emailMatch, saveCheck } from '@/lib/match-api';
import { dayOf } from '@/lib/month';
import { report } from '@/lib/report';
import { firstName } from '@/lib/sub-options';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useMatchAction } from '@/lib/use-match-action';

/** A check counts for a year. This is where the next one goes, and what brings a hanging flower back up. */
export default function RenewCheck() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // What they saved, until this screen closes. The match itself is already up to date by then.
  const [renewed, setRenewed] = useState<{ thirsty: boolean; until: string } | null>(null);
  return (
    <BenchGate id={id}>
      {(match, place) => (renewed ? <Renewed match={match} place={place} {...renewed} /> : <RenewForm match={match} onRenewed={setRenewed} />)}
    </BenchGate>
  );
}

function RenewForm({ match, onRenewed }: { match: Match; onRenewed: (how: { thirsty: boolean; until: string }) => void }) {
  const screen = useRef<ScreenHandle>(null);
  const { doing, problem, run } = useMatchAction();
  const [today] = useState(() => dayOf(new Date()));
  const [helping, setHelping] = useState<'run' | 'worry' | null>(null);
  const before = match.check!.finished_on!;
  // Most schools use the same company again.
  const answers = useCheckAnswers({ company: match.check!.company, after: before });
  const name = firstName(match.sub!.name);
  const state = checkState(match, today);
  useLeaveGuard(!!answers.finished && doing !== 'save', 'The date you typed will be lost.');

  async function save() {
    const wrong = answers.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    Keyboard.dismiss();
    const { company, finishedOn } = answers.value();
    const worked = await run('save', 'renewing a background check', async () => {
      await saveCheck(match.id, company, finishedOn);
      emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about a renewed check'));
    });
    if (worked) onRenewed({ thirsty: state === 'ran_out', until: renewBy(finishedOn, today) });
  }

  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title="Background check" back="/home" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Save the new check" busyLabel="Saving" busy={doing === 'save'} onPress={save} />
        </>
      }>
      <Callout icon="shield">
        {state === 'ran_out'
          ? `${name}'s check ran out on ${renewBy(before, today)}. Add a new one, and ${name} counts again.`
          : `${name}'s check is good until ${renewBy(before, today)}.${state === 'due' ? ' Add the new one when you have it.' : ''}`}
      </Callout>
      <CheckFields answers={answers} />
      <View>
        <TextLink label="How do I run a new one?" onPress={() => setHelping('run')} />
        <TextLink label="The report worries me" onPress={() => setHelping('worry')} />
      </View>
      <Sheet open={!!helping} title={helping === 'worry' ? 'Before you decide' : 'Run a new check'} onClose={() => setHelping(null)}>
        {helping === 'worry' && <Text type="lead">If the report could change your mind, do these first, in this order.</Text>}
        <StepRows steps={helping === 'worry' ? notice(name) : steps(name)} />
        <Button label="Got it" onPress={() => setHelping(null)} />
      </Sheet>
    </Screen>
  );
}

function Renewed({ match, place, thirsty, until }: { match: Match; place: number; thirsty: boolean; until: string }) {
  const name = firstName(match.sub!.name);
  const title = `${name}'s check is renewed`;
  return (
    <Screen footer={<Button label="Done" onPress={() => router.back()} />}>
      <View style={styles.renewed}>
        <Watering flower={flowerOf(place)} thirsty={thirsty} said={`${title}. Good until ${until}.`} />
        <View style={styles.words} accessible>
          <Text type="title" style={styles.title}>
            {title}
          </Text>
          <Text type="lead" color="muted" style={styles.center}>
            {match.bench?.paused_at ? `Good until ${until}. ${name} is still paused.` : thirsty ? `Good until ${until}. ${name} counts for your days again.` : `Good until ${until}.`}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  renewed: { flexGrow: 1, justifyContent: 'center', gap: 24, paddingTop: 12 },
  words: { gap: 8 },
  title: { textAlign: 'center', fontSize: 30, lineHeight: 38 },
});
