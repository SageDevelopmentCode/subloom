/** Whole dollars an hour. The database holds the same limits. */
export const RATE_MIN = 10;
export const RATE_MAX = 100;
export const RATE_START = 25;

export const SHIFTS = [
  { label: 'Half day', hours: 3.5 },
  { label: 'Day', hours: 7 },
  { label: 'Long day', hours: 8 },
] as const;

export function clampRate(rate: number): number {
  return Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(rate)));
}

/** What a shift pays, with cents only when there are any. */
export function shiftPay(rate: number, hours: number): string {
  const pay = rate * hours;
  return `$${pay.toFixed(Number.isInteger(pay) ? 0 : 2)}`;
}
