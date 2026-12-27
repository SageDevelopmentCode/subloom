/**
 * Whether words hold a way to get in touch. Schools read them before the two are connected.
 * The database has the same rule in `private.has_contact`.
 */
export function hasContact(words: string): boolean {
  return (
    /@|https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|edu|me|us|app|info)\b/i.test(words) || /(\d[\s().+-]*){10,}/.test(words)
  );
}

/** For words schools read before the two are connected. `empty` is what to say when there are none. */
export function checkPublicWords(value: string, empty: string): string | null {
  if (!value.trim()) return empty;
  return hasContact(value) ? 'Leave out emails, phone numbers and links.' : null;
}
