import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { StepRows, type StepRow } from '@/components/match/step-rows';
import { Button, TextLink } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { askForCheck } from '@/lib/chat';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { emailMatch, orderCheck, saveCheck } from '@/lib/match-api';
import { report } from '@/lib/report';
import { firstName } from '@/lib/sub-options';
import { addToDraft } from '@/lib/use-chat';
import { useMatchAction } from '@/lib/use-match-action';
import { useNow } from '@/lib/use-now';
import { checkFinished, dateOf, dateWords, formatDate } from '@/lib/when';

const DECISIONS = [
  { value: 'go', label: 'Go ahead', icon: 'thumb' },
  { value: 'no', label: 'I may say no', icon: 'pause' },
] as const;

/** From the canvas. Someone who knows hiring rules in Texas should read these before release. */
const steps = (name: string): StepRow[] => [
  { icon: 'search', title: 'Order from a screening company', line: 'ID, county criminal and sex-offender. You pay them.' },
  { icon: 'sign', title: `${name} signs consent`, line: `The company emails ${name} the form.` },
  { icon: 'paper', title: 'Read the report', line: 'It goes to you. We never see it.' },
];
const notice = (name: string): StepRow[] => [
  { icon: 'mail', title: `Send ${name} a copy and their rights`, line: 'Before you decide. The company can help.' },
  { icon: 'clock', title: `Give ${name} time to reply`, line: 'Reports can hold mistakes.' },
  { icon: 'chat', title: 'Decide, then send a final notice' },
];

/** The school runs the check outside the app. We keep who ran it and when it finished. */
export function SchoolCheck({ match }: { match: Match }) {
  const screen = useRef<ScreenHandle>(null);
  const second = useRef<TextInputRef>(null);
  const { doing, problem, run } = useMatchAction();
  const { check } = match;
  const now = useNow();
  const [decision, setDecision] = useState<'go' | 'no' | null>(check?.saved_at ? 'go' : null);
  const [company, setCompany] = useState(check?.company ?? '');
  const [finished, setFinished] = useState(check?.finished_on ? formatDate(check.finished_on.replace(/(\d+)-(\d+)-(\d+)/, '$2$3$1')) : '');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const name = firstName(match.sub?.name);
  const back = { pathname: '/chat/[id]', params: { id: match.id } } as const;

  const wrongCompany = company.trim().length < 2 ? 'Enter who ran the check.' : null;
  const wrongDate = checkFinished(finished, now);

  const tell = () => void emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about the background check'));

  async function order() {
    const worked = await run('order', 'saying the background check is ordered', async () => {
      await orderCheck(match.id);
      tell();
    });
    if (!worked) return;
    haptics.success();
    screen.current?.scrollToTop();
    AccessibilityInfo.announceForAccessibility(`We told ${name} to look for an email`);
  }

  async function save() {
    setTried(true);
    if (wrongCompany) return screen.current?.reveal('company', wrongCompany);
    if (wrongDate) return screen.current?.reveal('finished', wrongDate);
    Keyboard.dismiss();
    const worked = await run('save', 'saving a background check', async () => {
      await saveCheck(match.id, company, dateOf(finished)!);
      tell();
    });
    if (!worked) return;
    // The chat opens the flower. That is the moment, so nothing competes with it here.
    setDone('Saved');
    setTimeout(() => router.dismissTo(back), 500);
  }

  if (match.status !== 'talking') return <Passed name={name} match={match} />;

  const ordered = !!check?.ordered_at;
  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title="Background check" back={back} />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {!ordered ? (
            <Button label="I ordered it" busyLabel="Saving" busy={doing === 'order'} hint={`Tells ${name} to look for an email`} onPress={order} />
          ) : decision === 'go' ? (
            <Button label={check?.saved_at ? 'Save the change' : 'Save and unlock the visit'} busyLabel="Saving" busy={doing === 'save'} done={done} onPress={save} />
          ) : (
            <Button kind="secondary" label="Back to chat" onPress={() => router.dismissTo(back)} />
          )}
        </>
      }>
      {!ordered ? (
        <>
          <Text type="lead">{`Every sub gets checked before they meet your kids. Here is how it goes.`}</Text>
          <StepRows steps={steps(name)} />
          <Callout icon="mail">{`The company needs ${name}'s full name and email. Only ${name} can share those.`}</Callout>
          <TextLink
            icon="chat"
            label={`Ask ${name} in the chat`}
            onPress={() => {
              addToDraft(match.id, askForCheck(match.sub!.name));
              router.dismissTo(back);
            }}
          />
        </>
      ) : (
        <>
          <Callout icon="mail">{`We told ${name} to look for the consent form. Come back here when the report is in.`}</Callout>
          <Field name="decision" label="You read the report. What now?">
            <ChoiceRows options={DECISIONS} selected={decision} onPress={setDecision} />
          </Field>
          {decision === 'go' && (
            <Animated.View entering={FadeIn.duration(180)} style={{ gap: 16 }}>
              <TextField
                name="company"
                label="Who ran it?"
                value={company}
                onChangeText={setCompany}
                error={tried ? wrongCompany : null}
                placeholder="Company"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={80}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => second.current?.focus()}
              />
              <TextField
                ref={second}
                name="finished"
                label="Finished"
                value={finished}
                onChangeText={(words) => setFinished(words.length < finished.length ? words : formatDate(words))}
                error={tried ? wrongDate : null}
                placeholder="MM/DD/YYYY"
                keyboardType="number-pad"
                maxLength={10}
              />
              <Note icon="shield">{`We keep these two lines and nothing from the report.`}</Note>
            </Animated.View>
          )}
          {decision === 'no' && (
            <Animated.View entering={FadeIn.duration(180)} style={{ gap: 14 }}>
              <Text type="lead">{`If the report could change your mind, do these first, in this order.`}</Text>
              <StepRows steps={notice(name)} />
              <Text type="body" color="muted">
                Nothing is saved here, and {name} can&apos;t see that you looked. If you decide no, end the chat from its menu.
              </Text>
            </Animated.View>
          )}
        </>
      )}
    </Screen>
  );
}

/** Once it can't change anymore. */
function Passed({ name, match: { id, check } }: { name: string; match: Match }) {
  return (
    <Screen gap={18} header={<PlainHeader title="Background check" back={{ pathname: '/chat/[id]', params: { id } }} />}>
      <Callout icon="shield">
        {check?.saved_at ? `${check.company} finished ${name}'s check on ${dateWords(check.finished_on!)}.` : 'This chat has ended, so there is no check to run.'}
      </Callout>
    </Screen>
  );
}
