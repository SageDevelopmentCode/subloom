import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { TextLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';
import type { Upload } from '@/lib/uploads';

/** The big dashed box that starts an upload. */
export function UploadTarget({ label, onPress, wrong }: { label: string; onPress: () => void; wrong?: boolean }) {
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.target,
        wrong && { borderColor: Colors.danger },
        pressed && { backgroundColor: Colors.selected },
      ]}>
      <View style={styles.camera}>
        <Icon name="camera" size={36} color="#614300" />
      </View>
      <Text type="bodyBold" color="leaf" style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

type UploadRowProps = { upload: Upload; fallbackName: string; onRetry: () => void; onReplace: () => void };

/** One file: its name, how far along it is, and what to do when it fails. */
export function UploadRow({ upload, fallbackName, onRetry, onReplace }: UploadRowProps) {
  const { status, progress, name, preview, message } = upload;
  const failed = status === 'failed';
  return (
    <Animated.View entering={soft(FadeIn)} style={[styles.row, failed && styles.rowFailed]} accessibilityLiveRegion="polite">
      <View style={styles.line}>
        {preview ? (
          <Image source={{ uri: preview }} contentFit="cover" style={styles.preview} accessible={false} />
        ) : (
          <Icon name="paper" color={failed ? Colors.danger : Colors.leaf} />
        )}
        <Text type="bodyBold" numberOfLines={1} ellipsizeMode="middle" style={styles.name}>
          {name ?? fallbackName}
        </Text>
        <Badge
          label={{ sending: `${Math.round(progress * 100)}%`, failed: 'Not sent', done: 'Uploaded', empty: '' }[status]}
          tone={failed ? 'fix' : status === 'done' ? 'done' : 'wait'}
        />
      </View>
      {status === 'sending' && <ProgressBar progress={progress} />}
      {failed && (
        <Text type="note" color="danger">
          {message}
        </Text>
      )}
      {status !== 'sending' && (
        <View style={styles.actions}>
          {failed && <TextLink label="Try again" onPress={onRetry} />}
          <TextLink label={failed ? 'Use another' : 'Replace'} onPress={onReplace} />
        </View>
      )}
    </Animated.View>
  );
}

export function ProgressBar({ progress }: { progress: number }) {
  const fill = useAnimatedStyle(() => ({
    width: withTiming(`${Math.max(progress * 100, 4)}%`, { duration: 180 }),
  }));
  return (
    <View
      style={styles.bar}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  target: {
    minHeight: 168,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.leafDash,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
  },
  camera: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#FFF0C2',
  },
  row: {
    gap: 10,
    paddingTop: 13,
    paddingHorizontal: 14,
    paddingBottom: 13,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 22,
    backgroundColor: Colors.white,
  },
  rowFailed: { borderColor: Colors.danger },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  preview: { width: 48, height: 48, borderRadius: 12, backgroundColor: Colors.camera },
  name: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'center', marginVertical: -8 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.track },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: Colors.leafBright },
});
