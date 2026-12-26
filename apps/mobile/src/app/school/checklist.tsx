import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackButton, Button, TextLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Callout, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { canEdit, type Account } from '@/lib/account';
import { proofName } from '@/lib/proofs';
import { firstUnfinished, isStepDone, lastQuestion, stepStart, STEPS, type Step } from '@/lib/questions';
import { moveSchool } from '@/lib/school-api';
import { stateName } from '@/lib/us-states';
import { land } from '@/lib/land';
import { useSignOut } from '@/lib/use-sign-out';
import { useStep } from '@/lib/use-step';

const TITLES: Record<Step, string> = {
  1: 'Your account',
  2: 'About the school',
  3: 'Proof the school is real',
  4: 'Who runs it',
  5: 'Hiring steps',
};

const ACCREDITED: Record<string, string> = { yes: 'accredited', no: 'not accredited', unsure: 'not sure if accredited' };

/** What was answered, or what the step will ask for. */
function summary(account: Account, step: Step): string {
  const { profile, school } = account;
  const done = isStepDone(account, step);
  switch (step) {
    case 1:
      return done ? `${profile.full_name}, email confirmed` : 'Your name and mobile';
    case 2:
      if (!done) return 'Name, address and ages';
      return school!.age_min === school!.age_max
        ? `${school!.name}, age ${school!.age_min}`
        : `${school!.name}, ages ${school!.age_min} to ${school!.age_max}`;
    case 3:
      if (!done) return 'One paper, or a video call';
      return school!.proof_by_video ? 'By video call' : (proofName(school!.proof_type) ?? '');
    case 4:
      if (!done) return 'Your ID and a selfie';
      return school!.id_by_video ? 'By video call' : 'Your ID and selfie';
    case 5:
      if (!done) return school?.state && school.state !== 'TX' ? `Waitlist for ${stateName(school.state)}` : 'What your state asks for';
      return school!.state === 'TX' ? `Texas · ${ACCREDITED[school!.accreditation!]}` : (stateName(school!.state) ?? '');
  }
}

export default function ChecklistScreen() {
  const { account, saving, problem, save } = useStep();
  const { leaving, leave } = useSignOut();
  const [asking, setAsking] = useState(false);
  if (!account) return null;

  const status = account.school?.status ?? 'draft';
  const editable = canEdit(account);
  const next = firstUnfinished(account) ?? lastQuestion();
  const sent = status === 'in_review' || status === 'waitlist';

  async function takeBack() {
    setAsking(false);
    const moved = await save((current) => moveSchool(current.school!, 'draft'));
    if (moved) land(['/school/checklist']);
  }

  return (
    <Screen
      gap={12}
      header={
        <View style={styles.header}>
          {sent && <BackButton fallback="/school/review" />}
          <View style={styles.fill}>
            {editable && <Text type="small">{status === 'needs_more' ? 'Almost there' : 'Welcome back'}</Text>}
            <Text type="screenTitle">{sent ? 'Your answers' : 'Set up your school'}</Text>
            {editable && <Text type="small">Tap a step to open it</Text>}
          </View>
        </View>
      }
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {editable && (
            <Button
              label={next.id === 'send' ? 'Check and send' : `Go on with step ${next.step}`}
              onPress={() => router.push(next.route)}
            />
          )}
          {sent && (
            <Button
              kind="secondary"
              label="Change my answers"
              busyLabel="Opening your answers"
              busy={saving}
              onPress={() => setAsking(true)}
            />
          )}
        </>
      }>
      {status === 'needs_more' && (
        <Callout icon="chat">
          {account.school?.status_note ?? 'We need one more thing. Check your steps, then send it again.'}
        </Callout>
      )}
      {status === 'declined' && (
        <Callout icon="alert">
          {account.school?.status_note ?? 'We could not confirm your school, so it is not on Subloom.'}
        </Callout>
      )}
      <Card style={styles.list}>
        <Text type="bodyBold">Your details</Text>
        {STEPS.map((step) => {
          const done = isStepDone(account, step);
          return (
            <Row
              key={step}
              number={step}
              title={TITLES[step]}
              note={summary(account, step)}
              badge={done ? <Badge label="Done" tone="done" /> : <Badge label="To do" tone="idle" />}
              onPress={editable ? () => router.push(stepStart(account, step)) : undefined}
            />
          );
        })}
        <Row
          number={6}
          title="We review it"
          note={status === 'waitlist' ? 'When we open in your state' : 'Usually within 1 day'}
          badge={
            status === 'in_review' ? (
              <Badge label="In review" tone="wait" />
            ) : status === 'waitlist' ? (
              <Badge label="Waitlist" tone="wait" />
            ) : status === 'needs_more' ? (
              <Badge label="Needs you" tone="wait" />
            ) : status === 'declined' ? (
              <Badge label="Not approved" tone="fix" />
            ) : (
              <Badge label="After you send" tone="idle" />
            )
          }
        />
      </Card>
      <TextLink label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />

      <Sheet open={asking} title="Change your answers?" onClose={() => setAsking(false)}>
        <Text type="lead">
          {status === 'waitlist'
            ? 'You leave the waitlist until you send it again.'
            : 'We stop checking your school until you send it again.'}
        </Text>
        <Button label="Change my answers" onPress={takeBack} />
        <Button kind="secondary" label="Leave it as it is" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

type RowProps = { number: number; title: string; note: string; badge: React.ReactElement; onPress?: () => void };

function Row({ number, title, note, badge, onPress }: RowProps) {
  const content = (
    <>
      <Text type="note" style={styles.number}>
        {number}
      </Text>
      <View style={styles.fill}>
        <View style={[styles.title, !!onPress && styles.link]}>
          <Text type="label" color={onPress ? 'leaf' : 'ink'}>
            {title}
          </Text>
        </View>
        <Text type="small" numberOfLines={2}>
          {note}
        </Text>
      </View>
      {badge}
    </>
  );
  // A plain view when there is nothing to open, so a screen reader doesn't call it switched off.
  if (!onPress) {
    return (
      <View accessible style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.selected }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 8, paddingHorizontal: Gutter, paddingBottom: 12 },
  list: { gap: 4, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: Colors.lineSoft,
  },
  number: { width: 16 },
  title: { alignSelf: 'flex-start', marginBottom: 2 },
  link: { borderBottomWidth: 3, borderBottomColor: Colors.leafSoft },
});
