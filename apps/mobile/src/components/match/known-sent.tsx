import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { InviteFlight } from '@/components/match/invite-flight';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

/** The email to someone the school knows is on its way: what happens now, and where to go next. */
export function KnownSent({ name, onAgain }: { name: string; onAgain: () => void }) {
  return (
    <Screen
      footer={
        <>
          <Button label="Back to my bench" onPress={() => router.dismissTo('/home')} />
          <Button kind="secondary" label="Add someone else" onPress={onAgain} />
        </>
      }>
      <View style={styles.sent}>
        <InviteFlight />
        <View style={styles.words} accessible accessibilityLiveRegion="polite">
          <Text type="title" style={styles.title}>
            Your invite is on its way
          </Text>
          <Text type="lead" color="muted" style={styles.center}>
            {`We emailed ${name}. Once they sign up and we match their ID, they can say yes. You see it on your bench page.`}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  sent: { flexGrow: 1, justifyContent: 'center', gap: 24, paddingTop: 12 },
  words: { gap: 8 },
  title: { textAlign: 'center', fontSize: 30, lineHeight: 38 },
});
