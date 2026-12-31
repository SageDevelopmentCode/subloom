import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, View } from 'react-native';

import { BenchGate } from '@/components/bench/bench-gate';
import { flowerOf } from '@/components/bench/flowers';
import { Watering } from '@/components/bench/watering';
import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { CheckFields, useCheckAnswers } from '@/components/match/check-fields';
import { notice, steps } from '@/components/match/school-check';
import { StepRows } from '@/components/match/step-rows';
import { Button, TextLink } from '@/components/ui/button';
import { Callout, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { checkState, renewBy } from '@/lib/bench';
import { useDays, useDaysNow } from '@/lib/days';
import { daysPastCheck, pastWords } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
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
  // A slip in the date is fixed here too, also to an earlier day.
  const [fixing, setFixing] = useState(false);
  const [sure, setSure] = useState(false);
  const [fixed, setFixed] = useState(false);
  const { schoolDays, refresh } = useDays();
  const now = useDaysNow(60_000);
  const [helping, setHelping] = useState<'run' | 'worry' | null>(null);
  const before = match.check!.finished_on!;
  // Most schools use the same company again.
  const answers = useCheckAnswers({ company: match.check!.company, after: fixing ? null : before });
  const name = firstName(match.sub!.name);
  const state = checkState(match, today);
  useLeaveGuard(!!answers.finished && doing !== 'save' && !fixed, 'The date you typed will be lost.');

  // Booked days the right date would not reach. They hear what that does before it is saved.
  const [lost, setLost] = useState('');

  async function save(yes = false) {
    const wrong = answers.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    Keyboard.dismiss();
    const { company, finishedOn } = answers.value();
    const past = fixing ? daysPastCheck(schoolDays ?? [], match.id, finishedOn, now) : [];
    if (past.length > 0 && !yes) {
      setLost(pastWords(name, renewBy(finishedOn, today), past, today));
      return setSure(true);
    }
    const worked = await run('save', 'renewing a background check', async () => {
      await saveCheck(match.id, company, finishedOn);
      if (!fixing) emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about a renewed check'));
      // The days say which of them this check reaches.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      await refresh().catch(() => {});
    });
    setSure(false);
    // Nothing to celebrate about a typo.
    if (worked && fixing) {
      setFixed(true);
      haptics.success();
      AccessibilityInfo.announceForAccessibility('Saved');
      // The guard has to let go first.
      setTimeout(() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/bench/[id]', params: { id: match.id } })), 420);
      return;
    }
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
          <Button label={fixed ? 'Saved' : fixing ? 'Save the right date' : 'Save the new check'} busyLabel="Saving" busy={doing === 'save' && !sure} onPress={() => void save()} />
        </>
      }>
      <Callout icon="shield">
        {fixing
          ? `Enter the date on the report we have for ${name}.`
          : state === 'ran_out'
          ? `${name}'s check ran out on ${renewBy(before, today)}. Add a new one, and ${name} counts again.`
          : `${name}'s check is good until ${renewBy(before, today)}.${state === 'due' ? ' Add the new one when you have it.' : ''}`}
      </Callout>
      <CheckFields answers={answers} />
      <View>
        {!fixing && <TextLink label="How do I run a new one?" onPress={() => setHelping('run')} />}
        <TextLink label={fixing ? 'I have a new check' : 'The date we have is wrong'} onPress={() => setFixing(!fixing)} />
        <TextLink label="The report worries me" onPress={() => setHelping('worry')} />
      </View>
      <Sheet open={!!helping} title={helping === 'worry' ? 'Before you decide' : 'Run a new check'} onClose={() => setHelping(null)}>
        {helping === 'worry' && <Text type="lead">If the report could change your mind, do these first, in this order.</Text>}
        <StepRows steps={helping === 'worry' ? notice(name) : steps(name)} />
        <Button label="Got it" onPress={() => setHelping(null)} />
      </Sheet>
      <ConfirmSheet open={sure} title="Save this date?" line={lost} yes="Save it" no="Go back" busy={doing === 'save'} problem={problem} onYes={() => void save(true)} onClose={() => setSure(false)} />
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
