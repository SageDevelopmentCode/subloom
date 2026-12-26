import Svg, { Path } from 'react-native-svg';

import { ICON_PATHS, type IconName } from '@/components/ui/icon-paths';
import { Colors } from '@/constants/theme';

export type { IconName };

type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number };

/** Always decorative. Put the meaning in the text or label next to it. */
export function Icon({ name, size = 22, color = Colors.ink, strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      style={{ flexShrink: 0 }}>
      <Path d={ICON_PATHS[name]} />
    </Svg>
  );
}
