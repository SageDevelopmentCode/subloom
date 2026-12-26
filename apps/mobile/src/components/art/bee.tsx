// Drawn by hand to match the V3 Garden art design, which has no bee.
import Svg, { Circle, Ellipse, Path, type SvgProps } from 'react-native-svg';

/** A bee flying to the right. Its feet are at the bottom middle, and `BeeWings` goes on its back. */
export function Bee(props: SvgProps) {
  return (
    <Svg viewBox="0 0 64 48" {...props}>
      <Path d="M8 27L1.5 29.5L8 32.5z" fill="#4A3A2A" />
      <Ellipse cx="28" cy="29" rx="21" ry="14.5" fill="#FFC933" />
      <Path d="M7.5 32C10.5 39.5 18.5 43.5 28 43.5C37.5 43.5 45.5 39.5 48.5 32C41 37.5 15 37.5 7.5 32z" fill="#F2A81D" />
      <Path d="M16 16.9C12.8 24.5 12.8 33.5 16 41.1C18 42.2 20 42.8 22 43C18.8 34 18.8 24 22 15C20 15.3 18 15.9 16 16.9z" fill="#4A3A2A" />
      <Path d="M28.5 14.5C25.5 24 25.5 34 28.5 43.5C30.7 43.5 32.7 43.2 34.7 42.7C31.7 34 31.7 24 34.7 15.3C32.7 14.8 30.7 14.5 28.5 14.5z" fill="#4A3A2A" />
      <Ellipse cx="22" cy="19.5" rx="9" ry="2.2" fill="#FFE58E" opacity="0.55" />
      <Path d="M47 16Q47.5 8 53 6.5M52 17Q54 10.5 59 10.5" fill="none" stroke="#4A3A2A" strokeWidth="1.8" strokeLinecap="round" />
      <Circle cx="53.5" cy="6.3" r="2.2" fill="#4A3A2A" />
      <Circle cx="59.5" cy="10.6" r="2.2" fill="#4A3A2A" />
      <Circle cx="48" cy="26" r="11.5" fill="#FFD452" />
      <Circle cx="51.5" cy="24" r="2.3" fill="#3B2B3E" />
      <Circle cx="52.3" cy="23.2" r="0.8" fill="#FFFFFF" />
      <Circle cx="47" cy="29.5" r="2.5" fill="#F07BA4" opacity="0.6" />
      <Path d="M51 29.5Q53.5 31.8 56 29" fill="none" stroke="#4A3A2A" strokeWidth="1.5" strokeLinecap="round" />
      <Path d="M27 43Q28 46 31 46.5M35 42.5Q35 45.5 32.5 46.5" fill="none" stroke="#4A3A2A" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

/** Both wings, joined to the bee at the bottom middle so they can flutter from there. */
export function BeeWings(props: SvgProps) {
  return (
    <Svg viewBox="0 0 40 28" {...props}>
      <Ellipse cx="11.5" cy="14.5" rx="12.5" ry="7.5" fill="#BFE0F5" transform="rotate(48 11.5 14.5)" />
      <Ellipse cx="22.5" cy="13.5" rx="13.5" ry="8.5" fill="#FFFFFF" transform="rotate(-72 22.5 13.5)" />
      <Ellipse cx="23.5" cy="12" rx="8" ry="3.8" fill="#EDF6FC" transform="rotate(-72 23.5 12)" />
    </Svg>
  );
}
