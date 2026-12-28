import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, type SvgProps } from 'react-native-svg';

import { ArtCup, Certificate, SchoolBag } from '@/components/art/part-pictures';
import { PartFlower } from '@/components/profile/part-flower';
import { Colors } from '@/constants/theme';
import type { Part } from '@/lib/profile';

type Pictured = Exclude<Part, 'basics'>;

const PICTURES: Record<Pictured, ComponentType<SvgProps>> = { experience: SchoolBag, credentials: Certificate, strengths: ArtCup };

const SIZE = 58;

/** What a part is about, in a small square of the garden. Its flower blooms beside it once the part is done. */
export function PartPicture({ part, done }: { part: Pictured; done: boolean }) {
  const Picture = PICTURES[part];
  return (
    <View style={styles.frame}>
      <Svg width={SIZE} height={SIZE} viewBox="0 0 58 58" style={StyleSheet.absoluteFill}>
        <Path d="M0 40Q18 28 34 35T58 32V58H0z" fill="#C3DFAF" />
        <Path d="M0 50Q24 40 58 48V58H0z" fill="#A3CC8C" />
        {done && (
          <>
            <Path d="M10.5 34V54" stroke="#3F8350" strokeWidth={2} strokeLinecap="round" />
            <Path d="M10.5 50Q14 45 18 46Q16 50.5 10.5 50z" fill="#5DA35B" />
          </>
        )}
      </Svg>
      <Picture width={SIZE} height={SIZE} style={[styles.picture, done && styles.aside]} />
      {done && (
        <View style={styles.flower}>
          <PartFlower part={part} open size={FLOWER} />
        </View>
      )}
    </View>
  );
}

const FLOWER = 18;

const styles = StyleSheet.create({
  frame: { width: SIZE, height: SIZE, overflow: 'hidden', borderRadius: 16, backgroundColor: Colors.sky },
  picture: { position: 'absolute' },
  // Makes room for the flower on the left.
  aside: { transform: [{ translateX: 7 }, { translateY: 1 }, { scale: 0.9 }] },
  // On top of its stem.
  flower: { position: 'absolute', left: 10.5 - FLOWER / 2, top: 31 - FLOWER / 2 },
});
