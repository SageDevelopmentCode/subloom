import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button, TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { ProgressDots } from '@/components/ui/progress-dots';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, Radius } from '@/constants/theme';
import { signUpOf, type Side } from '@/lib/account';
import { choose } from '@/lib/choose';
import { cropToViewfinder } from '@/lib/crop';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { soft } from '@/lib/soft';
import type { Picked } from '@/lib/upload';
import { useUploads } from '@/lib/uploads';

type Part = 'front' | 'back' | 'selfie';

const KINDS = { front: 'id_front', back: 'id_back', selfie: 'selfie' } as const;

const WORDS = {
  front: { title: 'Scan your ID', hint: 'Fit the front inside the frame', take: 'Take the photo' },
  back: { title: 'Now the back', hint: 'Turn it over and fit it inside the frame', take: 'Take the photo' },
  selfie: { title: 'Now a selfie', hint: 'Good light. No hat or sunglasses.', take: 'Take selfie' },
};

/** A passport has one page to scan, not a front and a back. */
const PASSPORT_WORDS: (typeof WORDS)['front'] = {
  ...WORDS.front,
  title: 'Scan your passport',
  hint: 'Fit the photo page inside the frame',
};

/** Takes the ID photos and the selfie one after another. Each one sends while the next is taken. */
export function CameraScreen({ side }: { side: Side }) {
  const params = useLocalSearchParams<{ part?: Part; again?: string }>();
  const { account } = useSession();
  const uploads = useUploads();
  const camera = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  const [permission, askPermission] = useCameraPermissions();

  const [part, setPart] = useState<Part>(params.part ?? 'front');
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [shot, setShot] = useState<Picked | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  const passport = signUpOf(account)?.id_has_back === false;
  const words = passport && part === 'front' ? PASSPORT_WORDS : WORDS[part];
  const parts: Part[] = passport ? ['front', 'selfie'] : ['front', 'back', 'selfie'];
  const frameHeight = part === 'selfie' ? Math.min(372, height * 0.42) : 210;

  // They pressed "Start the camera" to get here, so this is the moment to ask.
  const mustAsk = permission?.status === 'undetermined';
  useEffect(() => {
    if (mustAsk) askPermission();
  }, [mustAsk, askPermission]);

  async function take() {
    if (!ready || taking) return;
    setTaking(true);
    setTrouble(null);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (!photo) throw new Error('No photo');
      haptics.press();
      const seen = await cropToViewfinder(photo.uri, { width: width - Gutter * 2, height: frameHeight });
      setShot({ ...seen, name: words.title, type: 'image' });
    } catch (error) {
      report(error, `taking a photo (${part})`);
      setTrouble('That photo did not work. Try again.');
    } finally {
      setTaking(false);
    }
  }

  async function choosePhoto() {
    const picked = await choose('photos');
    if (picked) setShot(picked);
  }

  function use(photo: Picked) {
    uploads.send(KINDS[part], photo);
    setShot(null);
    setReady(false);
    const following = parts[parts.indexOf(part) + 1];
    const selfieDone = following === 'selfie' && ['done', 'sending'].includes(uploads.get('selfie').status);
    if (following && !selfieDone) return setPart(following);
    // Taking one again started from the photos. The first time round they come next.
    if (params.again) router.back();
    else router.replace(`/${side}/person/photos`);
  }

  const blocked = permission && !permission.granted && permission.status !== 'undetermined';

  return (
    <Screen
      topInset={false}
      gap={14}
      footer={
        <>
          {trouble && <Problem>{trouble}</Problem>}
          {__DEV__ && !shot && <TextLink icon="photos" label="Choose a photo (test only)" onPress={choosePhoto} />}
          {shot ? (
            <>
              <Button label="Use this photo" onPress={() => use(shot)} />
              <Button kind="secondary" label="Take it again" onPress={() => setShot(null)} />
            </>
          ) : blocked ? (
            <Button
              label={permission.canAskAgain ? 'Turn on the camera' : 'Open Settings'}
              onPress={() => (permission.canAskAgain ? askPermission() : Linking.openSettings())}
            />
          ) : (
            <Button label={words.take} busyLabel="Hold still" busy={taking} onPress={take} />
          )}
        </>
      }>
      <Text type="title" style={styles.title}>
        {shot ? (part === 'selfie' ? 'Is your face clear?' : 'Can you read it?') : words.title}
      </Text>
      <ProgressDots
        stops={parts.map((name) => ({
          label: { front: passport ? 'Photo page' : 'Front', back: 'Back', selfie: 'Selfie' }[name],
          icon: ({ front: 'id', back: 'card', selfie: 'smile' } as const)[name],
          state: name === part ? 'now' : parts.indexOf(name) < parts.indexOf(part) ? 'done' : 'later',
        }))}
      />

      <View style={[styles.window, { height: frameHeight }]}>
        {permission?.granted && !shot && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={part === 'selfie' ? 'front' : 'back'}
            autofocus="on"
            onCameraReady={() => setReady(true)}
            onMountError={(event) => {
              report(event, 'starting the camera');
              setTrouble('The camera did not start. Close the app and try again.');
            }}
          />
        )}
        {shot ? (
          <Animated.View entering={soft(FadeIn.duration(180))} style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: shot.uri }}
              // The whole ID has to show here, or nobody could check its corners.
              contentFit={part === 'selfie' ? 'cover' : 'contain'}
              cachePolicy="none"
              style={StyleSheet.absoluteFill}
              accessibilityLabel="The photo you took"
            />
          </Animated.View>
        ) : (
          <View
            pointerEvents="none"
            style={[part === 'selfie' ? styles.oval : styles.cardFrame, { height: frameHeight - (part === 'selfie' ? 60 : 44) }]}>
            {!ready && (
              <Icon
                name={blocked ? 'hidden' : part === 'selfie' ? 'smile' : part === 'back' ? 'card' : 'id'}
                size={part === 'selfie' ? 96 : 68}
                color={Colors.white}
                strokeWidth={1.6}
              />
            )}
          </View>
        )}
        {taking && <Animated.View exiting={FadeOut} style={styles.flash} />}
      </View>

      {shot ? (
        <Note icon="eye">
          {part === 'selfie' ? 'In the light, with nothing covering it' : 'All four corners show, with no glare on the words'}
        </Note>
      ) : blocked ? (
        <Note icon="camera">The camera is off for Subloom. Turn it on, or go back and ask for a video call.</Note>
      ) : (
        <Note icon="eye">{words.hint}</Note>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  window: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: Radius.card,
    backgroundColor: Colors.camera,
  },
  cardFrame: {
    aspectRatio: 1.586,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.white,
    borderRadius: 18,
  },
  oval: {
    aspectRatio: 0.76,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.white,
    borderRadius: '50%',
  },
  flash: { ...StyleSheet.absoluteFill, backgroundColor: Colors.white },
  title: { paddingTop: 6 },
});
