import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { askedFor, dayNames, shortTimeLeft, timeLeft } from '@/lib/match';
import { emailMatch } from '@/lib/match-api';
import { report } from '@/lib/report';
import type { BenchRequest } from '@/lib/schools';
import { answerRequest, emailRequest } from '@/lib/schools-api';
import { useMatchAction } from '@/lib/use-match-action';

/** Under the profile of a sub who asked to join: yes opens the chat, and a no goes out kindly. */
export function RequestAnswer({ request, name, rate, now, onDeclined }: { request: BenchRequest; name: string; rate: number; now: number; onDeclined: () => void }) {
  const { doing, problem, run } = useMatchAction();
  const [asking, setAsking] = useState(false);

  async function yes() {
    let match: string | null = null;
    const worked = await run('yes', 'saying yes to a sub', async () => {
      match = await answerRequest(request.id, true);
      // The answer is saved. The sub also sees it in the app.
      if (match) emailMatch(match, 'news').catch((error) => report(error, 'emailing a yes'));
    });
    if (!worked || !match) return;
    haptics.success();
    AccessibilityInfo.announceForAccessibility(`You said yes to ${name}`);
    // Back goes to the list, not to a question that is already answered.
    router.replace({ pathname: '/chat/[id]', params: { id: match } });
  }

  async function no() {
    const worked = await run('no', 'saying no to a sub', async () => {
      await answerRequest(request.id, false);
      emailRequest(request.id, 'request_no').catch((error) => report(error, 'emailing a no'));
    });
    if (!worked) return;
    setAsking(false);
    onDeclined();
    AccessibilityInfo.announceForAccessibility('Your answer is sent');
  }

  return (
    <>
      <SlimCallout
        icon="person"
        end={shortTimeLeft(request, now)}
        spoken={`${name} asked to join your bench, for ${dayNames(request.days)} at $${request.rate} an hour. ${timeLeft(request, now)}.`}>
        {askedFor(request, rate)}
      </SlimCallout>
      {problem && !asking && <Problem>{problem}</Problem>}
      <View style={styles.answers}>
        <Button kind="secondary" label="Not now" style={styles.no} disabled={!!doing} onPress={() => setAsking(true)} />
        <Button label="Say yes" hint="Opens a chat, and an interview comes next" busyLabel="One moment" busy={doing === 'yes'} style={styles.yes} onPress={yes} />
      </View>
      <Sheet open={asking} title="Not now?" onClose={() => setAsking(false)}>
        <Text type="lead">{`We tell ${name} kindly that you are not adding subs right now. You can still invite them later.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Send my answer" busyLabel="Sending" busy={doing === 'no'} onPress={no} />
        <Button kind="secondary" label="Keep thinking" onPress={() => setAsking(false)} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  no: { flex: 1, minHeight: 54, borderColor: Colors.secondaryLine },
  yes: { flex: 1.6 },
});
