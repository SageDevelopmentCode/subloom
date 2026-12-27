/** What a link from the ask-for-vouch function looks like. */
export function isToken(value: string): boolean {
  return /^[\w-]{43}$/.test(value);
}
