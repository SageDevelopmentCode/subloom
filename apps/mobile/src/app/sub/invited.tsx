import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { SchoolScene } from '@/components/art/school-scene';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Hero, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Tints } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useInviters } from '@/lib/inviters';
import { report } from '@/lib/report';
import { refuseInviter } from '@/lib/schools-api';

const HOW: { icon: IconName; title: string; line: string }[] = [
  { icon: 'school', title: 'A teacher is out', line: 'The school asks if you can help' },
  { icon: 'thumb', title: 'Say yes or pass', line: 'Passing is always fine' },
  { icon: 'card', title: 'Teach and get paid', line: 'The school pays you' },
];

const start = () => router.push('/sub/account/name');

/** For someone a school invited by email, right after their code: who asked, and how it works. */
export default function Invited() {
  const { inviters, forget } = useInviters();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (inviters?.length === 0) return <Redirect href="/sub/account/name" />;
  if (!inviters) {
    return (
      <Screen hero={<Hero scene={SchoolScene} ratio={362 / 212} />}>
        <EmptyResult opacity={1} />
      </Screen>
    );
  }
  const [{ id, name, school, person }] = inviters;
  const others = inviters.length - 1;

  async function refuse() {
    setBusy(true);
    setProblem(null);
    try {
      await refuseInviter(id);
      setAsking(false);
      AccessibilityInfo.announceForAccessibility('Thank you for telling us. The invite is gone.');
      // With nobody left, the page moves on to the first question.
      forget(id);
    } catch (error) {
      report(error, 'refusing an invite from a school');
      haptics.error();
      setProblem(explainBriefly(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      gap={18}
      hero={<Hero scene={SchoolScene} ratio={362 / 212} />}
      footer={
        <>
          <Button label="Join the bench" onPress={start} />
          <TextLink label="I do not know this school" onPress={() => setAsking(true)} />
        </>
      }>
      <View style={styles.words}>
        <Text type="title" style={[styles.center, styles.big]}>
          {name ? `Join our bench, ${name}?` : 'Join our bench?'}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {`${person || 'Someone'} at ${school} invited you${others > 0 ? `, and so did ${others} more ${others === 1 ? 'school' : 'schools'}` : ''}`}
        </Text>
      </View>
      <Card style={styles.card}>
        {HOW.map(({ icon, title, line }, i) => (
          <View key={title} style={styles.step} accessible>
            <View style={[styles.badge, { backgroundColor: Tints[i + 2].bg }]}>
              <Icon name={icon} size={23} color={Tints[i + 2].ink} />
            </View>
            <View style={styles.fill}>
              <Text type="strong">{title}</Text>
              <Text type="body" color="muted">
                {line}
              </Text>
            </View>
          </View>
        ))}
      </Card>
      <Text type="body" color="muted" style={styles.center}>
        First you make a short profile, and we check who you are. Then you can say yes.
      </Text>

      <Sheet open={asking} title="You do not know them?" onClose={() => setAsking(false)}>
        <Text type="lead">{`We take the invite from ${school} away and our team looks into it. You can still make your profile.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Take it away" busyLabel="One moment" busy={busy} onPress={refuse} />
        <Button kind="secondary" label="Go back" disabled={busy} onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  words: { gap: 4 },
  big: { fontSize: 32, lineHeight: 40 },
  card: { gap: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
});
