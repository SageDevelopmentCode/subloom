import Svg, { Path, type SvgProps } from 'react-native-svg';

import { Put } from '@/components/art/card-garden';
import { Daisy, School } from '@/components/art/splash-scene';

/** Low hills with a small schoolhouse on the right, so there is room for words beside it. Any bigger, and its flag reaches the clock on phones without a notch. */
export function NearScene(props: SvgProps) {
  return (
    <Svg viewBox="0 0 402 150" {...props}>
      <Path d="M0 112Q96 84 200 104T402 92V150H0z" fill="#BFDDB4" />
      <Path d="M0 126Q130 98 262 118T402 112V150H0z" fill="#A3CC8C" />
      <Put part={School} x={347} bottom={136} scale={0.47} />
      <Put part={Daisy} x={291} bottom={140} scale={0.5} />
      <Path d="M0 142Q120 122 236 134T402 130V150H0z" fill="#8ABD76" />
    </Svg>
  );
}
