// Drawn by hand to match the V3 Garden art design, which has no letter.
import Svg, { Path, Rect, type SvgProps } from 'react-native-svg';

/** A closed letter with a leaf for a seal. */
export function Letter(props: SvgProps) {
  return (
    <Svg viewBox="0 0 72 50" {...props}>
      <Rect x="2" y="5" width="68" height="44" rx="8" fill="#E4DAC3" />
      <Rect x="2" y="2" width="68" height="44" rx="8" fill="#FFFFFF" stroke="#E4DAC3" strokeWidth="1.5" />
      <Path d="M5 42L28 23M67 42L44 23" stroke="#EFE6D2" strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M4 6L31 26.500Q36 30 41 26.500L68 6" fill="#FFF7E2" stroke="#E4DAC3" strokeWidth="2" strokeLinejoin="round" />
      <Path d="M36 19a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17" fill="#5DA35B" />
      <Path d="M32.500 31.500C32 26.500 35 23.500 40 23.500C40 28.500 37.500 31.500 32.500 31.500zM32 32.500L36 28.200" fill="#DCEDCD" stroke="#DCEDCD" strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}
