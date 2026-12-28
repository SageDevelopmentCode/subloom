// The can from the V3 Garden art design (see `WateringScene`), on its own so it can move.
import Svg, { Ellipse, Path, Rect, type SvgProps } from 'react-native-svg';

/** Width to height. The water comes out at the left edge, a third of the way down. */
export const CAN_RATIO = 134 / 84;

export function WateringCan(props: SvgProps) {
  return (
    <Svg viewBox="128 61 134 84" {...props}>
      <Path d="M232.4 96.4q38.4 -2.4 21.6 36" fill="none" stroke="#5688BC" strokeWidth="7.2" strokeLinecap="round" />
      <Path d="M184.4 127.6L146 89.2l8.4 -7.2L189.2 108.4z" fill="#5688BC" />
      <Path d="M136.4 94l19.2 -18l6 4.8l-18 18z" fill="#7FB0DE" />
      <Path d="M179.6 89.2H237.2L242 142H174.8z" fill="#7FB0DE" />
      <Path d="M218 89.2H237.2L242 142H218z" fill="#5688BC" opacity="0.55" />
      <Ellipse cx="208.4" cy="89.2" rx="28.8" ry="7.2" fill="#B5D5F2" />
      <Rect x="177.2" y="113.2" width="62.4" height="6" fill="#B5D5F2" opacity="0.9" />
      <Path d="M186.8 86.8q21.6 -31.2 43.2 0" fill="none" stroke="#5688BC" strokeWidth="6" strokeLinecap="round" />
    </Svg>
  );
}

/** One drop of its water. */
export function Drop(props: SvgProps) {
  return (
    <Svg viewBox="0 0 8 10" {...props}>
      <Path d="M4 0Q-1.500 6.500 4 10Q9.500 6.500 4 0z" fill="#7FBCEB" />
    </Svg>
  );
}
