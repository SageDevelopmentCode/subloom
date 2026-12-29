/** The database says "days" on the same line as news about a chat, so `MatchesProvider` hears it and passes it on. */
const listeners = new Set<() => void>();

export function onDaysChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const daysChanged = () => listeners.forEach((listener) => listener());
