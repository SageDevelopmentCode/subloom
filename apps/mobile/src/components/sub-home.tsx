import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BenchScene } from '@/components/art/bench-scene';
import { SubCard } from '@/components/sub-card';
import { TextLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Callout } from '@/components/ui/notice';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Account } from '@/lib/account';
import { haptics } from '@/lib/haptics';
import { markWelcomed, welcomed } from '@/lib/opening-seen';
import { firstName } from '@/lib/sub-options';
import { useSignOut } from '@/lib/use-sign-out';
import { useWatch } from '@/lib/use-watch';

/** What an approved sub sees until there is work to show. */
export function SubHome({ account }: { account: Account }) {
  const { leaving, leave } = useSignOut();
  // A reference can answer after they are in, and the team can take someone off again.
  useWatch('/home');
  const { profile, sub, references } = account;
  // The checks pop in once. After that this is just a home screen.
  const [firstTime] = useState(() => !welcomed(profile.id));
  const heard = references.filter((one) => one.heard_at).length;

  useEffect(() => {
    if (!firstTime) return;
    markWelcomed(profile.id);
    haptics.success();
  }, [firstTime, profile.id]);

  return (
    <Screen
      hero={<Hero scene={BenchScene} ratio={362 / 212} height={170} />}
      gap={18}
      footer={<TextLink label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />}>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          You are in, {firstName(profile.full_name)}!
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          Schools can find you once search opens.
        </Text>
      </View>
      <SubCard name={profile.full_name} sub={sub!} reveal={firstTime} />
      <Card style={styles.checks}>
        <Check icon="id" label="ID" note="Matched" tone="done" />
        <Check icon="search" label="Offender list" note="Searched" tone="done" />
        <Check icon="chat" label="References" note={`${heard} of ${references.length} in`} tone={heard === references.length ? 'done' : 'wait'} />
        <Check icon="shield" label="Background check" note="After a school picks you" tone="idle" />
      </Card>
      <Callout icon="card">Schools run and pay for the background check.</Callout>
    </Screen>
  );
}

function Check({ icon, label, note, tone }: { icon: IconName; label: string; note: string; tone: 'done' | 'wait' | 'idle' }) {
  return (
    <View style={styles.check} accessible>
      <Icon name={icon} size={24} color={Colors.leaf} />
      <Text type="bodyBold" style={styles.fill}>
        {label}
      </Text>
      <Badge label={note} tone={tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  heading: { gap: 6 },
  checks: { gap: 0, paddingVertical: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
});
