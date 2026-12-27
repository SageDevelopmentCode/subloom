// What the lists of schools and subs have in common.

export const PAGE_SIZE = 50;

/** A search made safe for a filter. Null when nothing is left to look for, empty when nothing was typed. */
export function like(search: string): string | null {
  // These characters mean something in a filter, so each one matches anything instead.
  const words = search.replace(/[,()"\\%*:_]+/g, '%').trim();
  return words && !/[^%\s]/.test(words) ? null : words;
}

export function isId(value: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
