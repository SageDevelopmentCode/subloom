import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { MatchGate } from '@/components/match/match-gate';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Callout, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { isOpen, otherName, type Match } from '@/lib/match';
import { reportMatch, type ReportReason } from '@/lib/match-api';
import { firstName } from '@/lib/sub-options';
import { useMatchAction } from '@/lib/use-match-action';

const REASONS = [
  { value: 'unsafe', label: 'I feel unsafe', icon: 'shield' },
  { value: 'rude', label: 'Rude or mean', icon: 'chat' },
  { value: 'money', label: 'Asked me for money', icon: 'card' },
  { value: 'fake', label: 'Not who they say they are', icon: 'id' },
  { value: 'other', label: 'Something else', icon: 'dots' },
] as const;

const NOTE_MAX = 500;

/** Tells our team about the other side, who never hears about it. */
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MatchGate id={id}>{(match) => <ReportForm match={match} />}</MatchGate>;
}

function ReportForm({ match }: { match: Match }) {
  const screen = useRef<ScreenHandle>(null);
  const { doing, problem, run } = useMatchAction();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  // It was open when they came here. Ending it is part of what this sends.
  const [canEnd] = useState(isOpen(match));
  const [endLabel] = useState(match.status !== 'bench' ? 'End this chat too' : match.sub ? 'Take them off my bench too' : 'Leave this bench too');
  const [andEnd, setAndEnd] = useState(true);
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState(false);
  const name = match.sub ? firstName(match.sub.name) : otherName(match);

  async function send() {
    if (!reason) {
      setMissing(true);
      screen.current?.reveal('reason', 'Pick what happened.');
      return;
    }
    if (await run('report', 'reporting a chat', () => reportMatch(match.id, reason, note, canEnd && andEnd))) setSent(true);
  }

  if (sent) {
    return (
      <Screen gap={18} header={<PlainHeader title="Thank you" back="/chat" />} footer={<Button label="Back to my chats" onPress={() => router.dismissTo('/chat')} />}>
        <Callout icon="shield">{`Our team will read this and the chat. ${name} won't know that you told us.`}</Callout>
        <Text type="lead">If anyone is in danger right now, call 911 first.</Text>
      </Screen>
    );
  }
  return (
    <Screen
      ref={screen}
      gap={20}
      header={<PlainHeader title="Report a problem" back={{ pathname: '/chat/[id]', params: { id: match.id } }} />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send to the team" busyLabel="Sending" busy={doing === 'report'} onPress={send} />
        </>
      }>
      <Text type="lead">{`${name} won't know that you told us. If anyone is in danger right now, call 911 first.`}</Text>
      <Field name="reason" label="What happened?" error={missing && !reason ? 'Pick what happened.' : null}>
        <ChoiceRows options={REASONS} selected={reason} wrong={missing && !reason} onPress={setReason} />
      </Field>
      <TextField name="note" label="Tell us more" aside="Optional" value={note} onChangeText={setNote} multiline maxLength={NOTE_MAX} placeholder="What should we know?" />
      {canEnd && <CheckRow label={endLabel} checked={andEnd} onPress={() => setAndEnd(!andEnd)} />}
    </Screen>
  );
}
