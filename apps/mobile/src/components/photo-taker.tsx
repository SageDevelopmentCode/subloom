import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { Button, TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, Radius } from '@/constants/theme';
import { choose } from '@/lib/choose';
import { cropToViewfinder } from '@/lib/crop';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { soft } from '@/lib/soft';
import type { Picked } from '@/lib/upload';

export type Part = 'front' | 'back' | 'selfie';

type PhotoTakerProps = {
  part: Part;
  words: { title: string; hint: string; take: string };
  /** While this runs, the photo stays on the screen. */
  onUse: (photo: Picked) => unknown;
  /** What went wrong with using it. */
  problem?: string | null;
  /** Under the hint, or while the camera is off. */
  note?: ReactNode;
  offNote: string;
  /** Where they are, when it takes more than one. */
  children?: ReactNode;
  /** Shows a tick on the photo before it goes on. */
  tick?: boolean;
};

/** How long the tick stays. */
const TICK = 520;

/** The camera with a frame to fit something in, and a look at the photo before it is used. */
export function PhotoTaker({ part, words, onUse, note, offNote, problem, children, tick }: PhotoTakerProps) {
  const camera = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  // Two cameras at once don't work, and the next screen may have one too.
  const front = useIsFocused();
  const [permission, askPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [shot, setShot] = useState<Picked | null>(null);
  const [ticked, setTicked] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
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

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function use(photo: Picked) {
    const goOn = async () => {
      await onUse(photo);
      setShot(null);
      setReady(false);
      setTicked(false);
    };
    if (!tick) return goOn();
    setTicked(true);
    haptics.success();
    timer.current = setTimeout(() => void goOn(), TICK);
  }

  const blocked = permission && !permission.granted && permission.status !== 'undetermined';

  return (
    <Screen
      topInset={false}
      gap={14}
      footer={
        <>
          {(trouble ?? problem) && <Problem>{(trouble ?? problem)!}</Problem>}
          {__DEV__ && !shot && <TextLink icon="photos" label="Choose a photo (test only)" onPress={choosePhoto} />}
          {shot ? (
            <>
              <Button label="Use this photo" busy={ticked} onPress={() => use(shot)} />
              <Button kind="secondary" label="Take it again" disabled={ticked} onPress={() => setShot(null)} />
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
      {children}

      <View style={[styles.window, { height: frameHeight }]}>
        {permission?.granted && front && !shot && (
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
        {ticked && (
          <Animated.View entering={soft(ZoomIn.duration(220))} style={styles.tick}>
            <Icon name="check" size={40} strokeWidth={3.4} color={Colors.white} />
          </Animated.View>
        )}
      </View>

      {shot ? (
        <Note icon="eye">
          {part === 'selfie' ? 'In the light, with nothing covering it' : 'All four corners show, with no glare on the words'}
        </Note>
      ) : blocked ? (
        <Note icon="camera">{offNote}</Note>
      ) : (
        <Note icon="eye">{words.hint}</Note>
      )}
      {note}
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
  tick: { position: 'absolute', width: 76, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 38, borderWidth: 4, borderColor: Colors.white, backgroundColor: Colors.leaf },
});
