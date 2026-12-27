// Drawn by hand to match the V3 Garden art design, which has no flower box.
import Svg, { Ellipse, G, Path, Rect, type SvgProps } from 'react-native-svg';

/** The size of the box, so the plants can stand in its soil. The front is drawn over their stems. */
export const PLANTER = { width: 200, height: 72, soil: 11 } as const;

/** The inside of the box and its shadow on the grass. Plants go on top of this. */
export function PlanterBack(props: SvgProps) {
  return (
    <Svg viewBox="0 0 200 72" {...props}>
      <Ellipse cx="104" cy="64" rx="96" ry="7" fill="#5F9950" opacity="0.55" />
      <Path d="M4 17L22 3H196L180 17z" fill="#F0B283" />
      <Path d="M14 15L27 6H186L175 15z" fill="#5B3A22" />
      <Path d="M20 15L31 8.5H178L170 15z" fill="#74492B" />
    </Svg>
  );
}

/** The boards that face us. */
export function PlanterFront(props: SvgProps) {
  return (
    <Svg viewBox="0 0 200 72" {...props}>
      <Path d="M176 24L192 11V48L174 64z" fill="#A85F37" />
      <Path d="M180 15L196 3V13L180 26z" fill="#C07748" />
      <Path d="M9 24H176L174 64H12z" fill="#CF8250" />
      <Path d="M10 43H175L174.700 46H10.300z" fill="#B06A3E" />
      <Path d="M9 25H176L175.800 30H9.200z" fill="#B06A3E" opacity="0.6" />
      <Rect x="4" y="14" width="176" height="12" rx="4" fill="#E7A273" />
      <Rect x="9" y="16" width="150" height="2.600" rx="1.300" fill="#F7C9A4" />
      <G stroke="#B87245" strokeWidth="1.600" strokeLinecap="round" opacity="0.8">
        <Path d="M24 36H52M66 38H84M118 35H156M28 54H70M96 55H112M130 53H162" />
      </G>
      <Path d="M30 27V64M157 27V64" stroke="#B06A3E" strokeWidth="1.400" opacity="0.5" />
    </Svg>
  );
}

type BudProps = SvgProps & { tip: string; shade: string };

/** A closed flower, with the color it will be just showing. */
export function Bud({ tip, shade, ...props }: BudProps) {
  return (
    <Svg viewBox="0 0 28 34" {...props}>
      <Path d="M14 3C20.500 9 22 16 19 24H9C6 16 7.500 9 14 3z" fill={tip} />
      <Path d="M14 3C20.500 9 22 16 19 24H14.500C16.500 16 16.500 9 14 3z" fill={shade} />
      <Path d="M5.500 14C6.500 19 9 21 12 22C11 26 9.500 28 8.500 28C4.500 25 3.500 19 5.500 14z" fill="#8CC873" />
      <Path d="M22.500 14C21.500 19 19 21 16 22C17 26 18.500 28 19.500 28C23.500 25 24.500 19 22.500 14z" fill="#5DA35B" />
      <Path d="M14 16C17.500 20 19 24 18 29C16.500 32 11.500 32 10 29C9 24 10.500 20 14 16z" fill="#74B765" />
    </Svg>
  );
}
