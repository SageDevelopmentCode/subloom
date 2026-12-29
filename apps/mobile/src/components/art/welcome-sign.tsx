// Drawn by hand to match the V3 Garden art design, which has no sign.
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text } from '@/components/ui/text';

/** Width to height. */
const RATIO = 76 / 78;

/** A wooden sign in the grass. Its foot is at the bottom edge. */
export function WelcomeSign({ width }: { width: number }) {
  return (
    <View style={{ width, height: width / RATIO }}>
      <Svg viewBox="0 0 76 78" width="100%" height="100%">
        <Rect x="34" y="34" width="8" height="44" rx="3" fill="#B87A40" />
        <Rect x="38.5" y="34" width="3.500" height="44" rx="1.700" fill="#95602F" />
        <Rect x="2" y="5" width="72" height="38" rx="8" fill="#B87A40" />
        <Rect x="2" y="2" width="72" height="38" rx="8" fill="#E0A868" />
        <Path d="M9 6.500H20M60 36H66" stroke="#F0C795" strokeWidth="2" strokeLinecap="round" />
        <Path d="M38 70C33 64 26 65 23 70C28 74 34 74 38 70zM38 73C43 66 50 67 53 72C48 77 42 77 38 73z" fill="#5DA35B" />
      </Svg>
      {/* The size of the sign decides the size of the words, not the phone. */}
      <View style={[styles.words, { height: (width / RATIO) * 0.54 }]}>
        <Text type="smallHeavy" allowFontScaling={false} style={[styles.word, { fontSize: width * 0.185, lineHeight: width * 0.215 }]}>
          {'Subs\nwelcome'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  word: { textAlign: 'center', color: '#5A3714' },
});
