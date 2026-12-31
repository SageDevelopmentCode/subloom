import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ProgressBar } from '@/components/ui/upload-card';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';
import type { Upload } from '@/lib/uploads';

type PhotoCardProps = { label: string; icon: IconName; upload: Upload; wrong?: boolean; onPress: () => void };

/** One photo to take: what it is, and how far it has got. */
export function PhotoCard({ label, icon, upload, wrong, onPress }: PhotoCardProps) {
  const { status, progress } = upload;
  const failed = status === 'failed';
  const caption = { empty: 'Tap to add', sending: 'Sending', failed: 'Tap to try again', done: 'Uploaded' }[status];
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${caption}`}
      accessibilityHint={status === 'done' ? 'Takes a new photo' : undefined}
      style={({ pressed }) => [
        styles.photo,
        (wrong || failed) && { borderColor: Colors.danger },
        pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 ${Colors.lineShade}` },
      ]}>
      <Icon name={icon} size={38} color={failed ? Colors.danger : Colors.leaf} strokeWidth={2} />
      <Text type="bodyBold">{label}</Text>
      {status === 'sending' ? (
        <View style={styles.photoBar}>
          <ProgressBar progress={progress} />
        </View>
      ) : (
        <Text type="small" color={failed ? 'danger' : 'muted'}>
          {caption}
        </Text>
      )}
      {status === 'done' && (
        <Animated.View entering={soft(ZoomIn.duration(220))} style={styles.tick}>
          <Icon name="check" size={14} strokeWidth={3.5} color={Colors.white} />
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  photo: {
    flex: 1,
    minHeight: 124,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: 12,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 22,
    backgroundColor: Colors.white,
  },
  photoBar: { alignSelf: 'stretch', height: 18, justifyContent: 'center' },
  tick: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.leaf,
  },
});
