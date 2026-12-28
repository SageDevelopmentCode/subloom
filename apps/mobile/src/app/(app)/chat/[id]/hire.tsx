import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { HirePath } from '@/components/match/hire-path';
import { MatchGate } from '@/components/match/match-gate';
import { Button, TextLink } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Radius, Tints } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { HireStep, Match } from '@/lib/match';
import { emailMatch, joinBench, setHireStep } from '@/lib/match-api';
import { shiftPay } from '@/lib/rate';
import { report } from '@/lib/report';
import { firstName } from '@/lib/sub-options';
import { useMatchAction } from '@/lib/use-match-action';
import { dateWords } from '@/lib/when';

/** The Texas Education Agency explains the list here and links to the search. */
const REGISTRY = 'https://tea.texas.gov/texas-educators/investigations/do-not-hire-registry';
const PATH = ['Interview', 'Check', 'Visit', 'Papers'];

/** The last things a school does before someone joins its bench. Each tick is saved, so they can come back. */
export default function HireScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MatchGate id={id}>{(match) => <HireList match={match} />}</MatchGate>;
}

function HireList({ match }: { match: Match }) {
  const { doing, problem, run } = useMatchAction();
  const name = firstName(match.sub?.name);
  const back = { pathname: '/chat/[id]', params: { id: match.id } } as const;
  // A tick shows right away and goes back if it could not be saved.
  const [ahead, setAhead] = useState<Partial<Record<HireStep, boolean>>>({});
  const isOn = (step: HireStep) => ahead[step] ?? match.hire?.[step] ?? false;
  const rows: Row[] = [
    { step: 'list', icon: 'search', title: 'State Do Not Hire list', line: `Look up ${name}. It holds people barred from school jobs, and it is free.` },
    { step: 'papers', icon: 'paper', title: 'Work papers', line: `${name} fills them in. You check the ID.` },
    { step: 'pay', icon: 'card', title: 'Agree on pay', line: `$${match.rate} an hour, ${shiftPay(match.rate, 7)} for a 7-hour day` },
  ];
  const left = rows.filter(({ step }) => !isOn(step)).length;
  const saved = !!match.hire && rows.every(({ step }) => match.hire![step]);
  // The last flower opens as the last tick goes in, not when they come back to a finished list.
  const [wasDone] = useState(saved);

  async function join() {
    const worked = await run('join', 'adding someone to the bench', async () => {
      await joinBench(match.id);
      emailMatch(match.id, 'news').catch((error) => report(error, 'emailing about the bench'));
    });
    if (worked) router.replace({ pathname: '/chat/[id]/bench', params: { id: match.id } });
  }

  return (
    <Screen
      gap={16}
      header={<PlainHeader title="Almost there" back={back} />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {left > 0 && (
            <Text type="note" style={styles.left} accessibilityLiveRegion="polite">
              {left === 1 ? '1 step left. Tap it when it is done.' : `${left} steps left. Tap each when it is done.`}
            </Text>
          )}
          <Button
            label={`Add ${name} to my bench`}
            busyLabel="One moment"
            busy={doing === 'join'}
            disabled={left > 0 || !saved}
            onPress={join}
          />
        </>
      }>
      <HirePath key={saved ? 'all' : 'some'} steps={PATH} done={saved ? 4 : 3} opening={saved && !wasDone} />
      {rows.map((row, i) => (
        <HireRow
          key={row.step}
          {...row}
          tint={Tints[i + 2]}
          matchId={match.id}
          on={isOn(row.step)}
          onAhead={(value) => setAhead((all) => ({ ...all, [row.step]: value }))}
        />
      ))}
      {match.check?.finished_on && <Note icon="shield" color={Colors.leaf}>{`${match.check.company} finished the background check on ${dateWords(match.check.finished_on)}.`}</Note>}
    </Screen>
  );
}

type Row = { step: HireStep; icon: IconName; title: string; line: string };
type HireRowProps = Row & {
  tint: (typeof Tints)[number];
  matchId: string;
  on: boolean;
  /** What to show until it is saved. Nothing goes back to what the server says. */
  onAhead: (value: boolean | undefined) => void;
};

/** Saves on its own, so three quick taps are three ticks. */
function HireRow({ step, icon, title, line, tint, matchId, on, onAhead }: HireRowProps) {
  const { doing, problem, run } = useMatchAction();

  async function flip() {
    haptics.select();
    onAhead(!on);
    await run(step, 'ticking off a hiring step', () => setHireStep(matchId, step, !on));
    onAhead(undefined);
  }

  return (
    <View style={styles.block}>
      <Pressable
        onPress={flip}
        disabled={!!doing}
        accessibilityRole="checkbox"
        accessibilityLabel={`${title}. ${line}`}
        accessibilityState={{ checked: on, busy: !!doing }}
        style={({ pressed }) => [styles.row, on && styles.on, pressed ? styles.down : { boxShadow: `0 3px 0 ${on ? Colors.mintEdge : Colors.lineShade}` }]}>
        <View style={[styles.badge, { backgroundColor: tint.bg }]}>
          <Icon name={icon} size={23} color={tint.ink} />
        </View>
        <View style={styles.fill}>
          <Text type="strong">{title}</Text>
          <Text type="body" color="muted">
            {line}
          </Text>
        </View>
        <View style={[styles.ring, on && styles.ringOn]}>
          {on && (
            <Animated.View entering={ZoomIn.duration(200)}>
              <Icon name="check" size={17} strokeWidth={3.5} color={Colors.white} />
            </Animated.View>
          )}
        </View>
      </Pressable>
      {problem && <Problem>{problem}</Problem>}
      {step === 'list' && !on && (
        <TextLink icon="globe" label="Open the state list" onPress={() => void Linking.openURL(REGISTRY).catch((error) => report(error, 'opening the state list'))} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  block: { gap: 6 },
  left: { textAlign: 'center' },
  row: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
  },
  on: { borderColor: Colors.mintEdge, backgroundColor: Colors.selected },
  down: { transform: [{ translateY: 3 }], boxShadow: 'none' },
  badge: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  ring: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.field, borderRadius: 16, backgroundColor: Colors.white },
  ringOn: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
});
