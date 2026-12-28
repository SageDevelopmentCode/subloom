// Drawn by hand to match the V3 Garden art design, which has no closed flowers.
import Svg, { Path, type SvgProps } from 'react-native-svg';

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
