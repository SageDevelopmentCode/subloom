import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Cell, PanelTitle } from '@/components/profile/panel';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { shortDay } from '@/lib/month';
import { report } from '@/lib/report';
import { pauseMe } from '@/lib/schools-api';
import { useSession } from '@/lib/session';
import { soft } from '@/lib/soft';

/** Hides them, or brings them back. The garden above closes or opens at the same time. */
function usePause() {
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** True when it worked. */
  async function pause(paused: boolean): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    try {
      await pauseMe(paused);
      haptics.success();
      AccessibilityInfo.announceForAccessibility(paused ? 'Paused. Schools can no longer find you.' : 'You are back. Schools can find you again.');
      // It is saved. The page catches up the next time it is opened.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      await refresh().catch(() => {});
      return true;
    } catch (error) {
      report(error, paused ? 'pausing their profile' : 'ending their pause');
      haptics.error();
      setProblem(explainBriefly(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, problem, pause };
}

const WHAT_HAPPENS: { icon: IconName; line: string }[] = [
  { icon: 'hidden', line: 'New schools can\'t find you or invite you' },
  { icon: 'chat', line: 'Your chats stay open' },
  { icon: 'leaf', line: 'You stay on your benches, and they see you are taking a break' },
];

/** The last part of My week. It says what a pause does before it happens. */
export function PausePart({ sub }: { sub: Sub }) {
  const { busy, problem, pause } = usePause();
  const [asking, setAsking] = useState(false);
  const paused = !!sub.paused_at;
  // What the sheet asked when it opened. It stays that way while it closes, also once the answer is saved.
  const [away, setAway] = useState(paused);

  function ask() {
    setAway(paused);
    setAsking(true);
  }

  return (
    <>
      <Cell name="pause" label={paused ? 'Paused. You are hidden' : 'Take a break. Hides you from schools'} onPress={ask} style={styles.part}>
        <View style={styles.row}>
          <View style={styles.fill}>
            <PanelTitle>{paused ? 'Paused' : 'Take a break'}</PanelTitle>
            <Text type="body" color="muted">
              {paused ? 'You are hidden from schools' : 'Hide from schools until you are back'}
            </Text>
          </View>
          <Icon name="pause" color={Colors.leafBright} />
        </View>
      </Cell>
      <Sheet open={asking} title={away ? 'Ready to come back?' : 'Take a break?'} onClose={() => setAsking(false)}>
        {away ? (
          <Text type="lead">Schools can find and invite you again, with the same week and rate as before.</Text>
        ) : (
          <View style={styles.list}>
            {WHAT_HAPPENS.map(({ icon, line }) => (
              <View key={icon} style={styles.fact}>
                <Icon name={icon} size={23} color={Colors.leaf} />
                <Text type="lead" style={styles.fill}>
                  {line}
                </Text>
              </View>
            ))}
          </View>
        )}
        {problem && <Problem>{problem}</Problem>}
        <Button label={away ? 'I am back' : 'Pause my profile'} busyLabel="One moment" busy={busy} onPress={async () => (await pause(!away)) && setAsking(false)} />
        <Button kind="secondary" label={away ? 'Not yet' : 'Keep me visible'} disabled={busy} onPress={() => setAsking(false)} />
      </Sheet>
    </>
  );
}

/** At the top of the profile, so nobody forgets that they are hidden. */
export function PausedCard({ sub }: { sub: Sub }) {
  const { busy, problem, pause } = usePause();
  return (
    <Animated.View entering={soft(FadeInDown.duration(240))}>
      <Card style={styles.card}>
        <View style={styles.fact}>
          <Icon name="pause" size={24} color={Colors.waitInk} />
          <View style={styles.fill}>
            <Text type="strong">You are taking a break</Text>
            <Text type="body" style={{ color: Colors.waitInk }}>
              {`Hidden from schools since ${shortDay(new Date(sub.paused_at!))}`}
            </Text>
          </View>
        </View>
        {problem && <Problem>{problem}</Problem>}
        <Button label="I am back" busyLabel="One moment" busy={busy} onPress={() => void pause(false)} />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  part: { paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  list: { gap: 13, paddingVertical: 2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  card: { gap: 12, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
});
