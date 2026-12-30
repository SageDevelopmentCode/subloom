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

/** In cents, by the minute. The database has the same rule in `private.pay_cents`. */
export const payCents = (rate: number, minutes: number) => Math.round((rate * minutes * 100) / 60);

/** "$175", "$178.33" or "$1,590", with cents only when there are any. */
export function moneyWords(cents: number): string {
  const [dollars, rest] = (cents / 100).toFixed(2).split('.');
  return `$${dollars.replace(/\B(?=(\d{3})+$)/g, ',')}${rest === '00' ? '' : `.${rest}`}`;
}

/** What a shift pays. */
export const shiftPay = (rate: number, hours: number) => moneyWords(payCents(rate, hours * 60));
