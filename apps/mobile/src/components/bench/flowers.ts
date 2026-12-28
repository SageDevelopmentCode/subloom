import type { ComponentType } from 'react';

import { Aster, Cornflower, Poppy, Sunflower } from '@/components/art/step-marks';
import { Hues } from '@/constants/theme';

export type Flower = {
  art: ComponentType<{ width: number; height: number }>;
  /** The colors of its bud. */
  tip: string;
  shade: string;
  /** Behind it, wherever it stands for someone. */
  soft: string;
  edge: string;
};

/** Each sub has a flower of their own, so they are easy to follow from one screen to the next. */
export const FLOWERS: readonly Flower[] = [
  { art: Sunflower, tip: '#FFC933', shade: '#F2A81D', soft: Hues.gold.bg, edge: Hues.gold.edge },
  { art: Aster, tip: '#C9A5EA', shade: '#A47CD0', soft: Hues.purple.bg, edge: Hues.purple.edge },
  { art: Poppy, tip: '#F2785C', shade: '#D65440', soft: Hues.coral.bg, edge: Hues.coral.edge },
  { art: Cornflower, tip: '#7DB2E8', shade: '#4E86C6', soft: Hues.blue.bg, edge: Hues.blue.edge },
];

/** The flower of the sub in this place on the bench. */
export const flowerOf = (place: number): Flower => FLOWERS[Math.max(place, 0) % FLOWERS.length];
