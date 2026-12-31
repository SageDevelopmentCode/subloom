import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Facts } from '@/components/day/facts';
import { AskForCall } from '@/components/sign-up/ask-for-call';
import { TurnedDown } from '@/components/sign-up/turned-down';
import { BackButton, Button, TextLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Callout, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { canEdit, signUpOf, type Account, type Side } from '@/lib/account';
import { STEPS, type Step } from '@/lib/flow';
import { land } from '@/lib/land';
import { schoolFlow } from '@/lib/questions';
import { photoTips } from '@/lib/safety';
import { moveSchool } from '@/lib/school-api';
import { moveSub } from '@/lib/sub-api';
import { subFlow } from '@/lib/sub-questions';
import { useSignOut } from '@/lib/use-sign-out';
import { useStep } from '@/lib/use-step';
import { useWatch } from '@/lib/use-watch';

type ChecklistProps = {
  side: Side;
  title: string;
  steps: Record<Step, string>;
  /** What was answered, or what the step will ask for. */
  summary: (account: Account, step: Step) => string;
  /** Steps that wait until we open in their state. */
  later?: (account: Account) => readonly Step[];
  /** Said when the team turned them down without a message of its own. */
  declined: string;
  /** What taking it back stops, before the word "until". */
  stops: string;
  /** More to say under the list. */
  children?: ReactNode;
};

/** Every step with what is done and what is left. The way back in, and the place to fix things. */
export function Checklist({ side, title, steps, summary, later, declined, stops, children }: ChecklistProps) {
  const { account, saving, problem, save } = useStep();
  const { leaving, leave } = useSignOut();
  const [asking, setAsking] = useState(false);
  const status = signUpOf(account)?.status ?? 'draft';
  const sent = status === 'in_review' || status === 'waitlist';
  useWatch(sent ? `/${side}/review` : status === 'declined' ? `/${side}/checklist` : null);
  if (!account) return null;
  if (status === 'declined') return <TurnedDown side={side} account={account} fallback={declined} />;

  const { firstUnfinished, isStepAsked, isStepDone, lastQuestion, stepStart } = side === 'sub' ? subFlow : schoolFlow;
  const signUp = signUpOf(account);
  const editable = canEdit(account);
  const tips = status === 'needs_more' ? photoTips(signUp?.status_note) : [];
  const next = firstUnfinished(account) ?? lastQuestion();
  const left = (Object.keys(steps).map(Number) as Step[]).filter((step) => isStepAsked(account, step) && !isStepDone(account, step)).length;

  async function takeBack() {
    setAsking(false);
    const moved = await save((current) =>
      side === 'sub' ? moveSub(current.sub!, 'draft') : moveSchool(current.school!, 'draft')
    );
    if (moved) land([`/${side}/checklist`]);
  }

  return (
    <Screen
      gap={12}
      header={
        <View style={styles.header}>
          {sent && <BackButton fallback={`/${side}/review`} />}
          <View style={styles.fill}>
            {editable && <Text type="small">{status !== 'needs_more' ? 'Welcome back' : left > 1 ? 'Almost there' : 'Almost there. The rest is done'}</Text>}
            <Text type="screenTitle">{sent ? 'Your answers' : status === 'needs_more' ? 'We need one more thing' : title}</Text>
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
          {signUp?.status_note ?? 'We need one more thing. Check your steps, then send it again.'}
        </Callout>
      )}
      {tips.length > 0 && <Facts facts={tips.map((title) => ({ icon: 'camera', tint: 0, title }))} />}
      <Card style={styles.list}>
        <Text type="bodyBold">Your details</Text>
        {STEPS.map((step) => {
          const asked = isStepAsked(account, step) && !later?.(account).includes(step);
          const done = asked && isStepDone(account, step);
          return (
            <Row
              key={step}
              number={step}
              title={steps[step]}
              note={summary(account, step)}
              badge={<Badge label={done ? 'Done' : asked ? 'To do' : 'Later'} tone={done ? 'done' : 'idle'} />}
              onPress={editable && asked ? () => router.push(stepStart(account, step)) : undefined}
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
            ) : (
              <Badge label="After you send" tone="idle" />
            )
          }
        />
      </Card>
      {children}
      {status === 'needs_more' && <AskForCall phone={account.profile.phone} />}
      <TextLink label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />

      <Sheet open={asking} title="Change your answers?" onClose={() => setAsking(false)}>
        <Text type="lead">
          {status === 'waitlist' ? 'You leave the waitlist until you send it again.' : `${stops} until you send it again.`}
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
