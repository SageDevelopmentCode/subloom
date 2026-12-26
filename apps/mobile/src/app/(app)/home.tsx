import { StyleSheet, View } from 'react-native';

import { SchoolScene } from '@/components/art/school-scene';
import { TextLink } from '@/components/ui/button';
import { Hero, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useSession } from '@/lib/session';
import { useSignOut } from '@/lib/use-sign-out';

/** A placeholder until the school home is built. */
export default function HomeScreen() {
  const { account } = useSession();
  const { leaving, leave } = useSignOut();
  return (
    <Screen
      hero={<Hero scene={SchoolScene} ratio={362 / 212} height={205} />}
      footer={<TextLink label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />}>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          {account?.school?.name ?? 'Your school'} is ready
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          We checked your school and you are all set. Your bench opens here soon.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 6 },
  center: { textAlign: 'center' },
});
