import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { call } from '@/components/day/actions';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { HOTLINE } from '@/lib/safety';
import { soft } from '@/lib/soft';

/** Before anything else on the page. It works without a connection. */
export function CallFirst() {
  return (
    <View style={styles.first}>
      <Text type="strong" style={styles.words}>
        In danger right now?
      </Text>
      <Pressable
        onPressIn={haptics.press}
        onPress={() => call('911')}
        accessibilityRole="button"
        accessibilityLabel="Call 911"
        style={({ pressed }) => [styles.red, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: '0 3px 0 #75200F' }]}>
        <Icon name="phone" size={20} color={Colors.white} />
        <Text style={styles.label} maxFontSizeMultiplier={1.6}>
          Call 911
        </Text>
      </Pressable>
    </View>
  );
}

/** Texas asks everyone who works with kids to call themselves. Telling us does not do it for them. */
export function Hotline() {
  return (
    <Animated.View entering={soft(FadeInDown.duration(220))}>
      <Card style={styles.hotline}>
        <View accessible style={styles.about}>
          <Text type="strong">Call the child abuse hotline too</Text>
          <Text type="body">Telling us is not enough. Texas asks you to call yourself, within 24 hours. They ask for your name and number.</Text>
        </View>
        <Button kind="secondary" label={`Call ${HOTLINE.label}`} hint="The Texas Abuse Hotline, day and night" onPress={() => call(HOTLINE.phone)} />
        <TextLink label="Report it online" onPress={() => void Linking.openURL(HOTLINE.site).catch((error) => report(error, 'opening the hotline page'))} />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  first: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 11, paddingLeft: 16, paddingRight: 12, borderRadius: Radius.card, backgroundColor: Colors.dangerSoft },
  words: { flexGrow: 1, flexShrink: 1 },
  red: { minHeight: 48, flexGrow: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 3, paddingHorizontal: 18, borderRadius: Radius.pill, backgroundColor: Colors.danger },
  label: { fontFamily: Fonts.heavy, fontSize: 17, lineHeight: 23, color: Colors.white },
  hotline: { gap: 10, paddingBottom: 6, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  about: { gap: 3 },
});
