import type { ComponentType } from 'react';
import type { SvgProps } from 'react-native-svg';

import { Bud } from '@/components/art/bud';
import { Aster, Cornflower, Poppy, Sunflower } from '@/components/art/step-marks';
import type { Part } from '@/lib/profile';

type PartLook = { name: string; art: ComponentType<SvgProps>; tip: string; shade: string };

/** Each part of the profile has one flower, wherever it shows up. */
export const PART_LOOKS: Record<Part, PartLook> = {
  basics: { name: 'Basics', art: Sunflower, tip: '#FFC933', shade: '#F2A81D' },
  experience: { name: 'Experience', art: Aster, tip: '#C9A5EA', shade: '#A47CD0' },
  credentials: { name: 'Credentials', art: Poppy, tip: '#F2785C', shade: '#D65440' },
  strengths: { name: 'What I am great at', art: Cornflower, tip: '#7DB2E8', shade: '#4E86C6' },
};

/** Open once the part is finished, and a bud until then. */
export function PartFlower({ part, open, size }: { part: Part; open: boolean; size: number }) {
  const { art: Art, tip, shade } = PART_LOOKS[part];
  return open ? <Art width={size} height={size} /> : <Bud tip={tip} shade={shade} width={size} height={size} />;
}
