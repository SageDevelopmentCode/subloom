/** Colors, type and shapes from the V3 Garden art design. The design is light only. */

export const Colors = {
  ink: '#22301F',
  muted: '#596350',
  cream: '#FBF6EA',
  white: '#FFFFFF',

  leaf: '#2E6A4B',
  leafDark: '#1B4430',
  leafBright: '#5DA35B',
  leafSoft: '#A9CF92',
  leafDash: '#7FAE6B',
  selected: '#EEF6E6',
  mint: '#DCEDCD',
  mintEdge: '#BBD9A4',
  camera: '#CFE3BE',

  sky: '#DDEFFA',
  skyEdge: '#B9D9EC',
  sun: '#FFE28C',
  sunEdge: '#F3CD5C',
  sunSoft: '#FFEFBE',
  sunSoftEdge: '#F0D28A',
  gold: '#E0A81C',

  line: '#E4DAC3',
  lineSoft: '#F0E8D6',
  lineShade: '#EFE6D2',
  pillLine: '#DDD1B6',
  secondaryLine: '#CDC2A6',
  field: '#8F8466',
  placeholder: '#8E8872',
  sand: '#EFE7D4',
  track: '#EADFC6',
  idle: '#F1EADA',
  idleInk: '#7A745F',

  done: '#D3EBC5',
  doneInk: '#1F5637',
  waitInk: '#5F4100',
  danger: '#A5301C',
  dangerSoft: '#FBE4DC',
} as const;

/** Background and icon color pairs for the round icon badges, used in this order. */
export const Tints = [
  { bg: '#FFE28C', ink: '#614300' },
  { bg: '#FFF0C2', ink: '#6B4A00' },
  { bg: '#DDEFFA', ink: '#1F4E7D' },
  { bg: '#D6EEE4', ink: '#1C5A47' },
  { bg: '#DCEDCD', ink: '#245A3C' },
  { bg: '#FFE28C', ink: '#614300' },
] as const;

/** A soft fill, the solid edge that gives it depth, and an ink that reads on both. */
export const Hues = {
  gold: { bg: '#FFEFBE', edge: '#EBC974', ink: '#5F4100' },
  purple: { bg: '#F0E7FB', edge: '#CDB5E8', ink: '#54357F' },
  coral: { bg: '#FDE6DD', edge: '#EFB4A1', ink: '#86301C' },
  blue: { bg: '#DDEFFA', edge: '#AFD3E9', ink: '#1F4E7D' },
  teal: { bg: '#D6EEE4', edge: '#A3CFBC', ink: '#1C5A47' },
  green: { bg: '#E3F1D6', edge: '#BBD9A4', ink: '#245A3C' },
  white: { bg: '#FFFFFF', edge: '#E4DAC3', ink: '#596350' },
} as const;
export type Hue = keyof typeof Hues;

/** Each weight is its own font file, so set the family and never fontWeight. */
export const Fonts = {
  display: 'Baloo2-ExtraBold',
  displayBold: 'Baloo2-Bold',
  medium: 'Nunito-Medium',
  bold: 'Nunito-Bold',
  heavy: 'Nunito-ExtraBold',
} as const;

export const Radius = { tile: 20, card: 24, big: 30, pill: 999 } as const;

/** Space between the screen edge and its content. */
export const Gutter = 20;

export const MaxFormWidth = 480;
