import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Note } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { AGAIN, isOpen, isStarted, stepsLeft } from '@/lib/back-in';
import { backIn, changeBackIn, useBackIn } from '@/lib/back-in-store';

type IntroSheetProps = {
  open: boolean;
  /** What they just typed, or are signed in with. */
  oldEmail?: string;
  onClose: () => void;
};

/** What it takes to get back in, before anything is asked. */
export function IntroSheet({ open, oldEmail, onClose }: IntroSheetProps) {
  const all = useBackIn();
  const started = isStarted(all);
  const waiting = isOpen(all.standing);

  function start() {
    onClose();
    if (waiting) return router.push('/back-in/status');
    if (all.standing) changeBackIn(AGAIN);
    // Someone who starts from another email means that one.
    if (oldEmail) changeBackIn({ oldEmail: oldEmail.trim(), forgot: false });
    router.push(started ? stepsLeft(backIn())[0] : '/back-in/old');
  }

  return (
    <Sheet open={open} title="Get back in with your ID" onClose={onClose}>
      <View style={styles.notes}>
        <Note icon="id">Your ID, a selfie and a new email</Note>
        <Note icon="phone">A person calls the number on your account</Note>
        <Note icon="clock">You hear from us within 1 day, weekends too</Note>
      </View>
      <Button label={waiting ? 'See your request' : started ? 'Go on where you stopped' : 'Start'} onPress={start} />
    </Sheet>
  );
}

const styles = StyleSheet.create({ notes: { gap: 12, paddingBottom: 4 } });
