import Svg, { Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  check: 'M5 12.500l5 5L19 7',
  close: 'M6 6l12 12M18 6L6 18',
  alert: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7.500v5.500M12 16.400v.2',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3zM8 13a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  photos: 'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M14.500 9a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0 -3 0',
  paper: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h5',
  listing: 'M3 4h18v16H3zM7 9l1.500 1.500L11 8M14 9h4M7 15l1.500 1.500L11 14M14 15h4',
  key: 'M4 16a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M11 13l9-9M16 8l3 3',
  search: 'M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M16 16l5 5',
  hidden: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM4 21L20 3',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  video: 'M2 6h13v12H2zM15 11l7-4v10l-7-4z',
  id: 'M2 5h20v14H2zM6 10.5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M5 16c.5-2.500 5.500-2.500 6 0M14.500 10H19M14.500 14H19',
  card: 'M2 6h20v13H2zM2 10.500h20M6 15h4',
  smile: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M8 14c2 3 6 3 8 0M9 9v.6M15 9v.6',
  shield: 'M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5zM8.500 12l2.500 2.500 4.500-5',
  addPerson: 'M5 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6',
  person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c0-4 4-6 8-6s8 2 8 6',
  school: 'M3 21h18M5 21V11l7-5 7 5v10M10 21v-5h4v5M12 6V2h4v2h-4',
  book: 'M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14',
  calendar: 'M3 5h18v16H3zM3 10h18M8 2v5M16 2v5',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 22h4',
  chat: 'M3 4h18v13H11l-5 4v-4H3z',
  finger:
    'M12 11v4c0 2-.5 4-1.500 6M8 20c.8-2 1-3.500 1-6v-2a3 3 0 0 1 6 0v3c0 2-.3 4-1 6M5 17c.7-1.500 1-3 1-5a6 6 0 0 1 12 0c0 3 0 5-.5 7M4 9a8.500 8.500 0 0 1 15.500-1.500',
  pencil: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  blocks: 'M3 13h8v8H3zM13 13h8v8h-8zM8 3h8v8H8z',
  columns: 'M4 21h16M4 8h16l-8-5zM7 8v13M12 8v13M17 8v13',
  heart: 'M12 21C5 16 3 12 3 8.500A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 1.500C21 12 19 16 12 21z',
  leaf: 'M4 20C4 10 10 4 20 4c0 11-6 16-14 14M4 20l8-8',
  dots: 'M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
} as const;

export type IconName = keyof typeof PATHS;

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
      <Path d={PATHS[name]} />
    </Svg>
  );
}
