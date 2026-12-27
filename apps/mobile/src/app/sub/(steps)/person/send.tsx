import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WaitlistScene } from '@/components/art/waitlist-scene';
import { SubCard } from '@/components/sub-card';
import { TextLink } from '@/components/ui/button';
import { Callout, Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import { Text } from '@/components/ui/text';
import { haptics } from '@/lib/haptics';
import { markSent } from '@/lib/just-sent';
import { land } from '@/lib/land';
import { moveSub } from '@/lib/sub-api';
import { subFlow, type SubQuestionRoute } from '@/lib/sub-questions';
import { useUploads } from '@/lib/uploads';
import { OPEN_STATE, stateName } from '@/lib/us-states';
import { useStep } from '@/lib/use-step';
import { and } from '@/lib/week';

/** The last screen. In Texas it says what we check, elsewhere it offers the waitlist. Both send. */
export default function SendQuestion() {
  const { account, saving, problem, save } = useStep();
  const uploads = useUploads();
  const [missing, setMissing] = useState<SubQuestionRoute | null>(null);
  const sub = account?.sub;

  async function send() {
    const unfinished = account && subFlow.firstUnfinished(account);
    const gap = unfinished && unfinished.id !== 'send' ? unfinished.route : null;
    setMissing(gap);
    if (gap) return haptics.error();

    const sent = await save(async (current) => {
      if (!(await uploads.settled())) return false;
      await moveSub(current.sub!, 'in_review');
    });
    if (!sent) return;
    markSent();
    land(['/sub/review']);
  }

  const shared = {
    problem: missing ? 'One question still needs an answer.' : problem,
    busy: saving,
    busyLabel: 'Sending',
    onContinue: send,
    extra: missing && <TextLink label="Go to it" onPress={() => router.push(missing)} />,
  };

  if (sub?.state !== OPEN_STATE) {
    return (
      <QuestionScreen
        {...shared}
        title={`We are not in ${stateName(sub?.state) ?? 'your area'} yet`}
        lead="Join the waitlist. We keep your answers, and ask for your ID and references once we open there."
        label="Join the waitlist">
        <View style={styles.scene}>
          <WaitlistScene width={300} height={137} />
        </View>
      </QuestionScreen>
    );
  }

  const people = and(account!.references.map((one) => one.name.split(/\s+/)[0]));
  return (
    <QuestionScreen {...shared} title="Ready to send?" lead="This is what schools will see first." label="Send for review">
      <SubCard name={account!.profile.full_name} sub={sub} />
      <View style={styles.checks}>
        <Text type="label">What we check</Text>
        <Note icon="id">{sub.id_by_video ? 'Your ID, on a video call' : 'Your ID against your selfie'}</Note>
        <Note icon="search">Your name against the national sex offender list</Note>
        <Note icon="chat">What {people ?? 'your references'} can tell us</Note>
      </View>
      <Callout icon="shield">Schools run and pay for the background check, after they pick you.</Callout>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  scene: { alignItems: 'center', paddingTop: 12 },
  checks: { gap: 10 },
});
