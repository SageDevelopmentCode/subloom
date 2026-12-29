import Svg, { Circle, G, Path, type SvgProps } from 'react-native-svg';

import { CloudLeft, CloudRight, Daisy, Poppy, Sun, Sunflower, Tulip, type GardenPart } from '@/components/art/splash-scene';

/** The garden along the top of a sub's card. It is the same for everyone, so it gives nothing away about their score. */
export function CardGarden(props: SvgProps) {
  return (
    <Svg viewBox="0 0 360 124" preserveAspectRatio="xMidYMax slice" {...props}>
      <Circle cx="180" cy="112" r="150" fill="#FFFFFF" opacity="0.3" />
      <Circle cx="180" cy="112" r="96" fill="#FFFFFF" opacity="0.3" />
      <Put part={Sun} x={112} bottom={66} scale={0.86} />
      <Put part={CloudLeft} x={74} bottom={48} scale={0.7} />
      <Put part={CloudRight} x={252} bottom={50} scale={0.9} />
      <Path d="M0 84Q90 42 188 70T360 60V124H0z" fill="#C3DFAF" />
      <Path d="M0 102Q110 68 224 90T360 84V124H0z" fill="#A3CC8C" />
      <Put part={Sunflower} x={36} bottom={116} scale={0.86} />
      <Put part={Tulip} x={76} bottom={116} scale={0.8} />
      <Put part={Daisy} x={286} bottom={116} scale={0.8} />
      <Put part={Poppy} x={324} bottom={116} scale={0.86} />
      <Path d="M0 116Q120 98 236 109T360 106V124H0z" fill="#8ABD76" />
    </Svg>
  );
}

/** Stands one thing from the sign-up's garden here, by the middle of its foot. */
export function Put({ part: { box, art }, x, bottom, scale }: { part: GardenPart; x: number; bottom: number; scale: number }) {
  const [left, top, width, height] = box;
  return <G transform={`translate(${x - (left + width / 2) * scale} ${bottom - (top + height) * scale}) scale(${scale})`}>{art}</G>;
}
