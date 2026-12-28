// The butterfly from the V3 Garden art design (see `BenchScene`), in pink and split so its wings can fold.
import Svg, { Circle, Ellipse, Path, Rect, type SvgProps } from 'react-native-svg';

import { PINK } from '@/components/art/petals';

/** Both pairs, joined down the middle. */
export function ButterflyWings(props: SvgProps) {
  return (
    <Svg viewBox="-17 -14.5 34 29" {...props}>
      <Ellipse cx="-7" cy="-5" rx="8" ry="7" fill={PINK.front} transform="rotate(20 -7 -5)" />
      <Ellipse cx="7" cy="-5" rx="8" ry="7" fill={PINK.front} transform="rotate(-20 7 -5)" />
      <Ellipse cx="-5" cy="5" rx="5.5" ry="5" fill={PINK.light} />
      <Ellipse cx="5" cy="5" rx="5.5" ry="5" fill={PINK.light} />
      <Circle cx="-8" cy="-5.5" r="2.6" fill={PINK.back} />
      <Circle cx="8" cy="-5.5" r="2.6" fill={PINK.back} />
    </Svg>
  );
}

export function ButterflyBody(props: SvgProps) {
  return (
    <Svg viewBox="-17 -14.5 34 29" {...props}>
      <Rect x="-1.2" y="-9" width="2.4" height="18" rx="1.2" fill="#3B2B3E" />
      <Path d="M-0.5 -8Q-1.500 -12 -4.500 -13M0.500 -8Q1.500 -12 4.500 -13" fill="none" stroke="#3B2B3E" strokeWidth="1" strokeLinecap="round" />
    </Svg>
  );
}
