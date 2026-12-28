// Drawn by hand to match the V3 Garden art design. Each stands in a 58 by 58 frame.
import Svg, { Circle, Path, Rect, type SvgProps } from 'react-native-svg';

/** Past jobs with kids. */
export function SchoolBag(props: SvgProps) {
  return (
    <Svg viewBox="0 0 58 58" {...props}>
      <Path d="M24.5 15V12Q24.5 8 29 8T33.5 12V15" fill="none" stroke="#7E57AE" strokeWidth="2.6" />
      <Path d="M17 31H15.5Q13 31 13 34V42Q13 45 15.5 45H17z" fill="#7E57AE" />
      <Path d="M41 31H42.5Q45 31 45 34V42Q45 45 42.5 45H41z" fill="#6A4797" />
      <Path d="M16.5 25Q16.5 13 29 13T41.5 25V44Q41.5 48.5 37 48.5H21Q16.5 48.5 16.5 44z" fill="#C9A5EA" />
      <Path d="M29 13Q41.5 13 41.5 25V44Q41.5 48.5 37 48.5H33Q36.5 47 36.5 42V25Q36.5 15 29 13z" fill="#A47CD0" />
      <Path d="M20.5 33.5Q20.5 31.5 22.5 31.5H35.5Q37.5 31.5 37.5 33.5V42Q37.5 44.5 35 44.5H23Q20.5 44.5 20.5 42z" fill="#F0E7FB" />
      <Path d="M20.5 33.5Q20.5 31.5 22.5 31.5H35.5Q37.5 31.5 37.5 33.5V36H20.5z" fill="#8E65BD" />
      <Rect x="26.8" y="33.8" width="4.4" height="5" rx="1.2" fill="#FFC933" />
      <Path d="M23.5 23.5H34.5" stroke="#8E65BD" strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

/** A credential. Its rosette has no check, because our team may not have looked at it yet. */
export function Certificate(props: SvgProps) {
  return (
    <Svg viewBox="0 0 58 58" {...props}>
      <Rect x="9" y="14" width="40" height="28" rx="3.5" fill="#D9CDB0" />
      <Rect x="9" y="12" width="40" height="28" rx="3.5" fill="#FFFFFF" />
      <Rect x="12" y="15" width="34" height="22" rx="1.8" fill="none" stroke="#F3CD5C" strokeWidth="1.3" />
      <Path d="M21 20.5H37" stroke="#2E6A4B" strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M16.5 26H31M16.5 31H26" stroke="#CDC2A6" strokeWidth="1.9" strokeLinecap="round" />
      <Path d="M35.5 38L33 50.5L38.5 47.5V38z" fill="#F2785C" />
      <Path d="M41.5 38L44 50.5L38.5 47.5V38z" fill="#D65440" />
      <Circle cx="38.5" cy="28.9" r="2.5" fill="#F2785C" />
      <Circle cx="42.4" cy="30.3" r="2.5" fill="#F2785C" />
      <Circle cx="44.5" cy="33.9" r="2.5" fill="#F2785C" />
      <Circle cx="43.8" cy="38.0" r="2.5" fill="#F2785C" />
      <Circle cx="40.6" cy="40.7" r="2.5" fill="#F2785C" />
      <Circle cx="36.4" cy="40.7" r="2.5" fill="#F2785C" />
      <Circle cx="33.2" cy="38.1" r="2.5" fill="#F2785C" />
      <Circle cx="32.5" cy="33.9" r="2.5" fill="#F2785C" />
      <Circle cx="34.6" cy="30.3" r="2.5" fill="#F2785C" />
      <Circle cx="38.5" cy="35" r="6.4" fill="#F2785C" />
      <Circle cx="38.5" cy="35" r="4.2" fill="#FFE28C" />
      <Circle cx="38.5" cy="35" r="2.3" fill="#F3CD5C" />
    </Svg>
  );
}

/** What they are great at. */
export function ArtCup(props: SvgProps) {
  return (
    <Svg viewBox="0 0 58 58" {...props}>
      <Path d="M22 32L16.5 14.5L21 13L27.5 32z" fill="#FFC933" />
      <Path d="M24.8 32L18.8 13.7L21 13L27.5 32z" fill="#F2A81D" />
      <Path d="M16.5 14.5L16.7 7.5L21 13z" fill="#F7DDB5" />
      <Path d="M16.6 10.4L16.7 7.5L18.5 9.8z" fill="#5F4100" />
      <Path d="M33.5 32L38 10.5L43.5 11.6L39 32z" fill="#8CC873" />
      <Path d="M40.5 15.5L42.1 15.8M39.7 19.5L41.3 19.8M38.8 23.5L40.4 23.8" stroke="#3F8350" strokeWidth="1.2" strokeLinecap="round" />
      <Path d="M29.5 32V18" stroke="#8A5530" strokeWidth="2.6" />
      <Rect x="27.3" y="16" width="4.4" height="4" rx="0.8" fill="#CDC2A6" />
      <Path d="M27.3 16Q25.8 10.5 29.8 6Q33 11 31.7 16z" fill="#F2785C" />
      <Path d="M29.8 6Q33 11 31.7 16H29.8Q31 11 29.8 6z" fill="#D65440" />
      <Path d="M17 28.5H41L39 46Q38.7 48.5 36.2 48.5H21.8Q19.3 48.5 19 46z" fill="#7DB2E8" />
      <Path d="M35 28.5H41L39 46Q38.7 48.5 36.2 48.5H31.5Q34 48 34.3 45z" fill="#4E86C6" />
      <Path d="M17 28.5H41L40.6 32H17.4z" fill="#A9CDF0" />
      <Path d="M27.5 33.9L29 37L32.4 37.4L29.9 39.7L30.5 43L27.5 41.4L24.5 43L25.1 39.7L22.6 37.4L26 37z" fill="#FFE28C" />
    </Svg>
  );
}
