// Drawn in the V3 Garden art design, then split by hand so each part can move. Don't regenerate it.
import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

/** One part of the garden. Its box is x, y, width and height in the picture as a whole. */
export type GardenPart = { box: readonly [x: number, y: number, width: number, height: number]; art: ReactNode };

/** The area the whole picture covers. */
export const GARDEN = { top: -10, width: 402, height: 350 } as const;

export const Sun: GardenPart = {
  box: [252, 29, 66, 66],
  art: (
    <>
      <Circle cx="285" cy="62" r="32.3" fill="#FFE9A6" opacity="0.35" />
      <Circle cx="285" cy="62" r="24.6" fill="#FFE08A" opacity="0.5" />
      <Circle cx="285" cy="62" r="17" fill="#FFD452" />
      <Circle cx="280.8" cy="57.2" r="9.4" fill="#FFE58E" opacity="0.75" />
    </>
  ),
};

export const CloudLeft: GardenPart = {
  box: [38, 10, 68, 48],
  art: (
    <>
      <Rect x="40" y="39" width="62" height="17" rx="8.5" fill="#C9DDEE" />
      <Circle cx="56" cy="37" r="14" fill="#FFFFFF" />
      <Circle cx="75" cy="30" r="18" fill="#FFFFFF" />
      <Circle cx="90" cy="39" r="12" fill="#FFFFFF" />
      <Rect x="43" y="37" width="56" height="15" rx="7.5" fill="#FFFFFF" />
    </>
  ),
};

export const CloudRight: GardenPart = {
  box: [298, -10, 54, 38],
  art: (
    <>
      <Rect x="300" y="13.2" width="49.6" height="13.6" rx="6.8" fill="#C9DDEE" />
      <Circle cx="312.8" cy="11.6" r="11.2" fill="#FFFFFF" />
      <Circle cx="328" cy="6" r="14.4" fill="#FFFFFF" />
      <Circle cx="340" cy="13.2" r="9.6" fill="#FFFFFF" />
      <Rect x="302.4" y="11.6" width="44.8" height="12" rx="6" fill="#FFFFFF" />
    </>
  ),
};

export const FarHill: GardenPart = {
  box: [0, 110, 402, 230],
  art: (
    <>
      <Path d="M0 170Q100 100 210 146T402 128V340H0z" fill="#C3DFAF" />
    </>
  ),
};

export const LeafyTree: GardenPart = {
  box: [10, 80, 100, 116],
  art: (
    <>
      <Rect x="53.5" y="151.8" width="13" height="44.2" rx="3.9" fill="#8A5B36" />
      <Rect x="61.3" y="151.8" width="5.2" height="44.2" rx="2.6" fill="#6F4627" />
      <Circle cx="60" cy="141.4" r="11.7" fill="#5DA35B" />
      <Circle cx="37.9" cy="138.8" r="24.7" fill="#5DA35B" />
      <Circle cx="83.4" cy="136.2" r="26" fill="#5DA35B" />
      <Circle cx="60" cy="115.4" r="32.5" fill="#7DBB6B" />
      <Circle cx="41.8" cy="131" r="20.8" fill="#7DBB6B" />
      <Circle cx="79.5" cy="128.4" r="19.5" fill="#7DBB6B" />
      <Circle cx="50.9" cy="105" r="15.6" fill="#A7D68C" opacity="0.8" />
      <Circle cx="80.8" cy="118" r="7.8" fill="#A7D68C" opacity="0.7" />
    </>
  ),
};

export const Pine: GardenPart = {
  box: [316, 78, 72, 106],
  art: (
    <>
      <Rect x="346.4" y="164.4" width="11.2" height="19.6" rx="2" fill="#7A4E2D" />
      <Path d="M318.4 167.2L352 125.2L385.6 167.2z" fill="#4E9260" />
      <Path d="M352 167.2L352 125.2L385.6 167.2z" fill="#3A7B4E" opacity="0.7" />
      <Path d="M324 144.8L352 102.8L380 144.8z" fill="#4E9260" />
      <Path d="M352 144.8L352 102.8L380 144.8z" fill="#3A7B4E" opacity="0.7" />
      <Path d="M331 122.4L352 80.4L373 122.4z" fill="#4E9260" />
      <Path d="M352 122.4L352 80.4L373 122.4z" fill="#3A7B4E" opacity="0.7" />
    </>
  ),
};

export const MiddleHill: GardenPart = {
  box: [0, 180, 402, 160],
  art: (
    <>
      <Path d="M0 230Q120 170 250 210T402 200V340H0z" fill="#A3CC8C" />
    </>
  ),
};

export const School: GardenPart = {
  box: [121, 62, 165, 182],
  art: (
    <>
      <Rect x="137.3" y="170.1" width="132.2" height="71.9" rx="2.3" fill="#FFF1D6" />
      <Rect x="227.8" y="170.1" width="41.8" height="71.9" rx="0" fill="#F1DDB6" opacity="0.75" />
      <Path d="M125.7 174.7L203.4 121.4L281.1 174.7z" fill="#DB6B50" />
      <Path d="M203.4 121.4L281.1 174.7H234.7z" fill="#BD5039" opacity="0.8" />
      <Rect x="123.4" y="172.4" width="160.1" height="7" rx="3.5" fill="#A8432F" />
      <Path d="M158.2 156.2H213.8" fill="none" stroke="#EE8A70" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
      <Path d="M176.3 142.2H209.7" fill="none" stroke="#EE8A70" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
      <Rect x="151.2" y="188.6" width="25.5" height="27.8" rx="3.5" fill="#8A5730" />
      <Rect x="153.5" y="191" width="20.9" height="23.2" rx="2.3" fill="#BFE0F5" />
      <Path d="M164 191V214.2M153.5 202.6H174.4" fill="none" stroke="#FFF9EC" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x="148.9" y="217.6" width="30.2" height="7" rx="2.3" fill="#C98A4B" />
      <Circle cx="153.5" cy="216.5" r="3.5" fill="#F07BA4" />
      <Circle cx="160.5" cy="216.5" r="3.5" fill="#FFC933" />
      <Circle cx="167.4" cy="216.5" r="3.5" fill="#F2785C" />
      <Circle cx="174.4" cy="216.5" r="3.5" fill="#A47CD0" />
      <Rect x="232.4" y="188.6" width="25.5" height="27.8" rx="3.5" fill="#8A5730" />
      <Rect x="234.7" y="191" width="20.9" height="23.2" rx="2.3" fill="#BFE0F5" />
      <Path d="M245.2 191V214.2M234.7 202.6H255.6" fill="none" stroke="#FFF9EC" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x="230.1" y="217.6" width="30.2" height="7" rx="2.3" fill="#C98A4B" />
      <Circle cx="234.7" cy="216.5" r="3.5" fill="#F07BA4" />
      <Circle cx="241.7" cy="216.5" r="3.5" fill="#FFC933" />
      <Circle cx="248.6" cy="216.5" r="3.5" fill="#F2785C" />
      <Circle cx="255.6" cy="216.5" r="3.5" fill="#A47CD0" />
      <Path d="M188.3 242V209.5a15.1 15.1 0 0 1 30.2 0V242z" fill="#2E6A4B" />
      <Path d="M203.4 242V194.4" fill="none" stroke="#1F4E36" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="198.8" cy="222.3" r="1.9" fill="#FFD257" />
      <Circle cx="208" cy="222.3" r="1.9" fill="#FFD257" />
      <Rect x="181.4" y="237.9" width="44.1" height="5.2" rx="1.7" fill="#D9C7A2" />
      <Circle cx="203.4" cy="156.2" r="10.4" fill="#FFF6E4" />
      <Circle cx="203.4" cy="156.2" r="8.1" fill="#BFE0F5" />
      <Path d="M203.4 151.5V156.2H206.9" fill="none" stroke="#4A3A2A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x="193" y="101.6" width="20.9" height="20.9" rx="2.3" fill="#FFF1D6" />
      <Path d="M188.3 104L203.4 88.9L218.5 104z" fill="#BD5039" />
      <Path d="M203.4 90V65.7" fill="none" stroke="#8A5730" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M204.6 66.8q9.3 4.6 23.2 0v13.9q-13.9 4.6 -23.2 0z" fill="#FFC933" />
    </>
  ),
};

export const Bell: GardenPart = {
  box: [195, 106, 17, 15],
  art: (
    <>
      <Path d="M197.6 119q1.2 -10.4 5.8 -10.4q4.6 0 5.8 10.4z" fill="#F0BE4A" />
    </>
  ),
};

export const NearHill: GardenPart = {
  box: [0, 240, 402, 100],
  art: (
    <>
      <Path d="M0 282Q130 234 260 264T402 256V340H0z" fill="#8ABD76" />
    </>
  ),
};

export const Sunflower: GardenPart = {
  box: [14, 194, 60, 96],
  art: (
    <>
      <Path d="M44 288Q44 243.6 44 214" fill="none" stroke="#3F8350" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(44 274.7) rotate(-28)">
        <Path d="M0 0C6.7 -11.2 20 -10.1 26.6 0C20 8 6.7 8 0 0z" fill="#5DA35B" />
        <Path d="M0 0C6.7 8 20 8 26.6 0z" fill="#3F8350" opacity="0.55" />
      </G>
      <G transform="translate(44 265.8) rotate(208)">
        <Path d="M0 0C6.3 -10.6 18.9 -9.6 25.2 0C18.9 7.5 6.3 7.5 0 0z" fill="#8CC873" />
        <Path d="M0 0C6.3 7.5 18.9 7.5 25.2 0z" fill="#5DA35B" opacity="0.55" />
      </G>
      <G transform="translate(44 251) rotate(-34)">
        <Path d="M0 0C4.1 -6.8 12.2 -6.2 16.3 0C12.2 4.9 4.1 4.9 0 0z" fill="#5DA35B" />
        <Path d="M0 0C4.1 4.9 12.2 4.9 16.3 0z" fill="#3F8350" opacity="0.55" />
      </G>
      <Ellipse cx="46.3" cy="203.7" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-167.4 46.3 203.7)" />
      <Ellipse cx="50.5" cy="205.7" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-141.7 50.5 205.7)" />
      <Ellipse cx="53.5" cy="209.4" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-116 53.5 209.4)" />
      <Ellipse cx="54.6" cy="214" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-90.3 54.6 214)" />
      <Ellipse cx="53.5" cy="218.5" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-64.5 53.5 218.5)" />
      <Ellipse cx="50.6" cy="222.2" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-38.8 50.6 222.2)" />
      <Ellipse cx="46.4" cy="224.3" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(-13.1 46.4 224.3)" />
      <Ellipse cx="41.7" cy="224.3" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(12.6 41.7 224.3)" />
      <Ellipse cx="37.5" cy="222.3" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(38.3 37.5 222.3)" />
      <Ellipse cx="34.5" cy="218.6" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(64 34.5 218.6)" />
      <Ellipse cx="33.4" cy="214" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(89.7 33.4 214)" />
      <Ellipse cx="34.5" cy="209.5" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(115.5 34.5 209.5)" />
      <Ellipse cx="37.4" cy="205.8" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(141.2 37.4 205.8)" />
      <Ellipse cx="41.6" cy="203.7" rx="2.7" ry="5.8" fill="#F2A81D" transform="rotate(166.9 41.6 203.7)" />
      <Ellipse cx="44" cy="204.1" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-180 44 204.1)" />
      <Ellipse cx="48.3" cy="205.1" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-154.3 48.3 205.1)" />
      <Ellipse cx="51.8" cy="207.8" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-128.6 51.8 207.8)" />
      <Ellipse cx="53.7" cy="211.8" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-102.9 53.7 211.8)" />
      <Ellipse cx="53.7" cy="216.2" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-77.1 53.7 216.2)" />
      <Ellipse cx="51.8" cy="220.2" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-51.4 51.8 220.2)" />
      <Ellipse cx="48.3" cy="222.9" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(-25.7 48.3 222.9)" />
      <Ellipse cx="44" cy="223.9" rx="2.7" ry="5.8" fill="#FFC933" />
      <Ellipse cx="39.7" cy="222.9" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(25.7 39.7 222.9)" />
      <Ellipse cx="36.2" cy="220.2" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(51.4 36.2 220.2)" />
      <Ellipse cx="34.3" cy="216.2" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(77.1 34.3 216.2)" />
      <Ellipse cx="34.3" cy="211.8" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(102.9 34.3 211.8)" />
      <Ellipse cx="36.2" cy="207.8" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(128.6 36.2 207.8)" />
      <Ellipse cx="39.7" cy="205.1" rx="2.7" ry="5.8" fill="#FFC933" transform="rotate(154.3 39.7 205.1)" />
      <Circle cx="44" cy="214" r="6.7" fill="#6B3F22" />
      <Circle cx="44" cy="214" r="5.1" fill="#8A5530" />
      <Circle cx="47.2" cy="214" r="0.7" fill="#D99A55" />
      <Circle cx="45.6" cy="216.8" r="0.7" fill="#D99A55" />
      <Circle cx="42.4" cy="216.8" r="0.7" fill="#D99A55" />
      <Circle cx="40.8" cy="214" r="0.7" fill="#D99A55" />
      <Circle cx="42.4" cy="211.2" r="0.7" fill="#D99A55" />
      <Circle cx="45.6" cy="211.3" r="0.7" fill="#D99A55" />
    </>
  ),
};

export const Tulip: GardenPart = {
  box: [56, 228, 40, 62],
  art: (
    <>
      <Path d="M76 288Q76 261.6 76 244" fill="none" stroke="#3F8350" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(76 280.1) rotate(-28)">
        <Path d="M0 0C4 -6.7 11.9 -6 15.8 0C11.9 4.8 4 4.8 0 0z" fill="#5DA35B" />
        <Path d="M0 0C4 4.8 11.9 4.8 15.8 0z" fill="#3F8350" opacity="0.55" />
      </G>
      <G transform="translate(76 274.8) rotate(208)">
        <Path d="M0 0C3.7 -6.3 11.2 -5.7 15 0C11.2 4.5 3.7 4.5 0 0z" fill="#8CC873" />
        <Path d="M0 0C3.7 4.5 11.2 4.5 15 0z" fill="#5DA35B" opacity="0.55" />
      </G>
      <Path d="M67.4 235C65.2 250.6 70.6 256 76 256C81.4 256 86.8 250.6 84.6 235L79.6 241L76 232L72.4 241z" fill="#D4557F" />
      <Path d="M76 232C68.6 242.8 70 253.6 76 256C82 253.6 83.4 242.8 76 232z" fill="#F07BA4" />
      <Path d="M74.6 237.4C71.2 244 72.4 248.8 73.8 251.2" fill="none" stroke="#FBA9C4" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
};

export const Poppy: GardenPart = {
  box: [308, 224, 44, 66],
  art: (
    <>
      <Path d="M330 288Q330 258 330 238" fill="none" stroke="#3F8350" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(330 279) rotate(-28)">
        <Path d="M0 0C4.5 -7.6 13.5 -6.8 18 0C13.5 5.4 4.5 5.4 0 0z" fill="#5DA35B" />
        <Path d="M0 0C4.5 5.4 13.5 5.4 18 0z" fill="#3F8350" opacity="0.55" />
      </G>
      <G transform="translate(330 273) rotate(208)">
        <Path d="M0 0C4.2 -7.1 12.8 -6.5 17 0C12.8 5.1 4.2 5.1 0 0z" fill="#8CC873" />
        <Path d="M0 0C4.2 5.1 12.8 5.1 17 0z" fill="#5DA35B" opacity="0.55" />
      </G>
      <Ellipse cx="334.7" cy="238" rx="7.8" ry="6.8" fill="#D65440" />
      <Ellipse cx="325.3" cy="238" rx="7.8" ry="6.8" fill="#D65440" transform="rotate(180 325.3 238)" />
      <Ellipse cx="330" cy="242.7" rx="7.8" ry="6.8" fill="#F2785C" transform="rotate(90 330 242.7)" />
      <Ellipse cx="330" cy="233.3" rx="7.8" ry="6.8" fill="#F2785C" transform="rotate(-90 330 233.3)" />
      <Ellipse cx="330" cy="232" rx="4.4" ry="2.1" fill="#FF9E84" opacity="0.7" />
      <Circle cx="330" cy="238" r="2.6" fill="#3B2B3E" />
      <Circle cx="333.5" cy="238" r="0.5" fill="#3B2B3E" />
      <Circle cx="332.5" cy="240.5" r="0.5" fill="#3B2B3E" />
      <Circle cx="330" cy="241.5" r="0.5" fill="#3B2B3E" />
      <Circle cx="327.5" cy="240.5" r="0.5" fill="#3B2B3E" />
      <Circle cx="326.5" cy="238" r="0.5" fill="#3B2B3E" />
      <Circle cx="327.5" cy="235.5" r="0.5" fill="#3B2B3E" />
      <Circle cx="330" cy="234.5" r="0.5" fill="#3B2B3E" />
      <Circle cx="332.5" cy="235.5" r="0.5" fill="#3B2B3E" />
    </>
  ),
};

export const Daisy: GardenPart = {
  box: [334, 204, 56, 86],
  art: (
    <>
      <Path d="M362 288Q362 248.4 362 222" fill="none" stroke="#3F8350" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(362 276.1) rotate(-28)">
        <Path d="M0 0C5.9 -10 17.8 -9 23.8 0C17.8 7.1 5.9 7.1 0 0z" fill="#5DA35B" />
        <Path d="M0 0C5.9 7.1 17.8 7.1 23.8 0z" fill="#3F8350" opacity="0.55" />
      </G>
      <G transform="translate(362 268.2) rotate(208)">
        <Path d="M0 0C5.6 -9.4 16.8 -8.5 22.4 0C16.8 6.7 5.6 6.7 0 0z" fill="#8CC873" />
        <Path d="M0 0C5.6 6.7 16.8 6.7 22.4 0z" fill="#5DA35B" opacity="0.55" />
      </G>
      <Ellipse cx="364.5" cy="213.4" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-164 364.5 213.4)" />
      <Ellipse cx="368.8" cy="216.1" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-131.2 368.8 216.1)" />
      <Ellipse cx="370.9" cy="220.7" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-98.5 370.9 220.7)" />
      <Ellipse cx="370.2" cy="225.7" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-65.8 370.2 225.7)" />
      <Ellipse cx="366.9" cy="229.5" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-33 366.9 229.5)" />
      <Ellipse cx="362.1" cy="231" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(-0.3 362.1 231)" />
      <Ellipse cx="357.2" cy="229.6" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(32.4 357.2 229.6)" />
      <Ellipse cx="353.8" cy="225.8" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(65.1 353.8 225.8)" />
      <Ellipse cx="353.1" cy="220.8" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(97.9 353.1 220.8)" />
      <Ellipse cx="355.2" cy="216.1" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(130.6 355.2 216.1)" />
      <Ellipse cx="359.4" cy="213.4" rx="2.6" ry="5.4" fill="#DDE8F2" transform="rotate(163.3 359.4 213.4)" />
      <Ellipse cx="362" cy="213.3" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-180 362 213.3)" />
      <Ellipse cx="366.7" cy="214.7" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-147.3 366.7 214.7)" />
      <Ellipse cx="369.9" cy="218.4" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-114.5 369.9 218.4)" />
      <Ellipse cx="370.6" cy="223.2" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-81.8 370.6 223.2)" />
      <Ellipse cx="368.6" cy="227.7" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-49.1 368.6 227.7)" />
      <Ellipse cx="364.5" cy="230.3" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(-16.4 364.5 230.3)" />
      <Ellipse cx="359.5" cy="230.3" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(16.4 359.5 230.3)" />
      <Ellipse cx="355.4" cy="227.7" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(49.1 355.4 227.7)" />
      <Ellipse cx="353.4" cy="223.2" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(81.8 353.4 223.2)" />
      <Ellipse cx="354.1" cy="218.4" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(114.5 354.1 218.4)" />
      <Ellipse cx="357.3" cy="214.7" rx="2.4" ry="5.4" fill="#FFFFFF" transform="rotate(147.3 357.3 214.7)" />
      <Circle cx="362" cy="222" r="4.1" fill="#E9A21F" />
      <Circle cx="362" cy="221.6" r="3.3" fill="#FFC533" />
    </>
  ),
};
