import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { stepsLeft, type BackIn, type PhotoKind } from '@/lib/back-in';
import { sendPhotoAhead, sendRequest } from '@/lib/back-in-api';
import { backIn, photoUri, useBackIn } from '@/lib/back-in-store';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { markSent } from '@/lib/just-sent';
import { report } from '@/lib/report';
import { soft } from '@/lib/soft';

/** All of it once more, and what will happen, before it goes to our team. */
export default function SendRequest() {
  const all = useBackIn();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(false);

  // One that did not arrive the first time gets another try while they read.
  useEffect(() => {
    for (const kind of ['id_front', 'selfie'] as const) sendPhotoAhead(kind);
  }, []);

  async function send() {
    if (sending) return;
    const missing = stepsLeft(backIn())[0];
    if (missing !== '/back-in/send') return router.push(missing);
    setSending(true);
    setProblem(null);
    try {
      await sendRequest();
    } catch (error) {
      report(error, 'sending a request to get back in');
      setProblem(explain(error));
      return setSending(false);
    }
    done.current = true;
    markSent();
    haptics.success();
    router.dismissTo('/sign-in');
    router.push('/back-in/status');
  }

  // Someone opened this without the steps before it.
  if (!all.standing && !all.oldEmail && !all.oldPhone) return <Redirect href="/back-in/old" />;

  return (
    <QuestionScreen
      title="Ready to send?"
      gap={16}
      problem={problem}
      label="Send to our team"
      busy={sending}
      busyLabel="Sending"
      onContinue={send}
      smallPrint={
        <Text type="small" style={styles.center}>
          By sending, you agree that we compare your ID and selfie.
        </Text>
      }>
      <View style={styles.photos}>
        <Photo all={all} kind="id_front" label="Your ID" />
        <Photo all={all} kind="selfie" label="Your selfie" />
      </View>
      <RowGroup>
        <ProfileRow
          first
          name="old"
          icon={all.forgot ? 'phone' : 'mail'}
          tint={1}
          label={all.forgot ? all.oldPhone : all.oldEmail.trim()}
          note={all.forgot ? 'Your phone number' : 'Your old email'}
          hint="Opens it so you can change it"
          onPress={() => router.push('/back-in/old')}
        />
        <ProfileRow name="new" icon="mail" tint={4} label={all.newEmail.trim()} note="Your new email" hint="Opens it so you can change it" onPress={() => router.push('/back-in/new')} />
      </RowGroup>
      <View style={styles.notes}>
        <Note icon="phone">We call the number on your account</Note>
        <Note icon="mobile">All your phones are signed out after that</Note>
        <Note icon="bin" color="#245A3C">
          Photos deleted within 7 days of our answer
        </Note>
        {all.unfinished && <Note icon="sign">The sign-up you started with the new email goes away then</Note>}
      </View>
    </QuestionScreen>
  );
}

function Photo({ all, kind, label }: { all: BackIn; kind: PhotoKind; label: string }) {
  const photo = all.photos[kind];
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.push({ pathname: kind === 'selfie' ? '/back-in/selfie' : '/back-in/id', params: { again: '1' } })}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${photo?.sent ? 'It arrived' : 'Kept on your phone'}`}
      accessibilityHint="Takes a new photo"
      style={({ pressed }) => [styles.photo, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 ${Colors.lineShade}` }]}>
      <View style={styles.picture}>{photo && <Image source={{ uri: photoUri(photo.file) }} contentFit="cover" cachePolicy="none" style={StyleSheet.absoluteFill} />}</View>
      <Text type="bodyBold">{label}</Text>
      {photo?.sent && (
        <Animated.View entering={soft(ZoomIn.duration(220))} style={styles.tick}>
          <Icon name="check" size={14} strokeWidth={3.5} color={Colors.white} />
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  notes: { gap: 10 },
  photos: { flexDirection: 'row', gap: 10 },
  photo: { flex: 1, alignItems: 'center', gap: 7, padding: 8, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 22, backgroundColor: Colors.white },
  picture: { alignSelf: 'stretch', height: 104, overflow: 'hidden', borderRadius: Radius.tile - 6, backgroundColor: Colors.camera },
  tick: { position: 'absolute', top: 14, right: 14, width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 2, borderColor: Colors.white, backgroundColor: Colors.leaf },
});
