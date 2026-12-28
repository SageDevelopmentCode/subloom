// The month on a card, such as "Good to 11/2027". It counts until the last day of that month.

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Adds the slash as they type: 11/2027. A first digit over 1 can only be a whole month. */
export function formatMonth(value: string): string {
  let digits = value.replace(/\D/g, '');
  // "3/27" and "3/" mean March, and so does a 3 on its own.
  if (/^[2-9]/.test(digits) || /^1\//.test(value)) digits = `0${digits}`;
  digits = digits.slice(0, 6);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** The last day of a typed month as the database keeps it, or null when it isn't a month. */
export function monthEnd(value: string): string | null {
  const [, month, year] = /^(0[1-9]|1[0-2])\/(\d{2}|20\d{2})$/.exec(value.trim()) ?? [];
  if (!month) return null;
  const full = year.length === 2 ? `20${year}` : year;
  const last = new Date(Date.UTC(Number(full), Number(month), 0)).getUTCDate();
  return `${full}-${month}-${last}`;
}

/** Empty is fine, because not every card has a date. */
export function checkMonth(value: string, today = dayOf(new Date())): string | null {
  if (!value.trim()) return null;
  const end = monthEnd(value);
  if (!end) return 'Type the month and year, like 11/2027.';
  return end < today ? 'That date has passed. Add a card that is still good.' : null;
}

/** "2027-11-30" as "Nov 2027". */
export function monthWords(date: string): string {
  const [year, month] = date.split('-');
  return `${NAMES[Number(month) - 1]} ${year}`;
}

/** Today on this phone, written the way the database writes a date. */
export function dayOf(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

/** "Dec 3" */
export function shortDay(date: Date): string {
  return `${NAMES[date.getMonth()]} ${date.getDate()}`;
}

const WHOLE = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "August", or "August 2026" when that was another year than `today`. */
export function monthName(iso: string, today: string): string {
  const date = new Date(iso);
  const year = date.getFullYear();
  return `${WHOLE[date.getMonth()]}${year === Number(today.slice(0, 4)) ? '' : ` ${year}`}`;
}
