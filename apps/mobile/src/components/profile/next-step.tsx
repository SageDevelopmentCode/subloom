import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PART_LOOKS, PartFlower } from '@/components/profile/part-flower';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Hues } from '@/constants/theme';
import type { NextStep, Part } from '@/lib/profile';

type Words = { title: string; line: string; button: string; route: Href };

const PARTS: Record<Exclude<Part, 'basics'>, Words> = {
  experience: {
    title: 'Grow your next flower',
    line: 'Schools look at past jobs first.',
    button: 'Add a place you worked',
    route: '/profile/experience/add',
  },
  credentials: {
    title: 'Grow your next flower',
    line: 'Show schools what you are trained in.',
    button: 'Add a credential',
    route: '/profile/credentials/add',
  },
  strengths: {
    title: 'Grow your next flower',
    line: 'Help schools picture you with their kids.',
    button: 'Say what you are great at',
    route: '/profile/strengths',
  },
};

function wordsFor(step: NextStep): Words {
  if (step.kind === 'part') return PARTS[step.part];
  if (step.kind === 'done') return { title: 'All in bloom', line: 'Keep your week up to date.', button: 'See what schools see', route: '/profile/view' };
  return {
    title: `${step.name} needs a look`,
    line: step.state === 'expired' ? 'The date on it has passed.' : 'We could not confirm it.',
    button: 'Fix it',
    route: '/profile/credentials',
  };
}

/** The one thing to do now, over the bottom of the garden. `praise` takes the place of the title for that visit. */
export function NextStepCard({ step, praise }: { step: NextStep; praise?: string }) {
  const { title, line, button, route } = wordsFor(step);
  const part = step.kind === 'part' ? step.part : null;
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.spot, { backgroundColor: part ? Hues[PART_LOOKS[part].hue].bg : step.kind === 'fix' ? Colors.dangerSoft : Colors.mint }]}>
          {part ? (
            <PartFlower part={part} open size={40} />
          ) : (
            <Icon name={step.kind === 'fix' ? 'alert' : 'check'} size={26} strokeWidth={2.8} color={step.kind === 'fix' ? Colors.danger : Colors.leaf} />
          )}
        </View>
        <View style={styles.words}>
          <Text type="strong">{praise ?? title}</Text>
          <Text type="body" color="muted">
            {line}
          </Text>
        </View>
      </View>
      <Button label={button} onPress={() => router.push(route)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  // A soft shadow as well as the edge, because this one floats over a picture.
  card: { gap: 13, padding: 16, boxShadow: `0 4px 0 ${Colors.line}, 0 12px 24px rgba(34, 48, 31, 0.13)` },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  spot: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27 },
  words: { flex: 1, gap: 1 },
});
