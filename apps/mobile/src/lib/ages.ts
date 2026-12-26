export const AGE_MIN = 2;
export const AGE_MAX = 18;

export type Ages = { min: number; max: number };

/** Moves one end of the range. It stops at the other end instead of pushing it. */
export function moveAge(ages: Ages, end: keyof Ages, to: number): Ages {
  return end === 'min'
    ? { ...ages, min: Math.max(AGE_MIN, Math.min(to, ages.max)) }
    : { ...ages, max: Math.min(AGE_MAX, Math.max(to, ages.min)) };
}
