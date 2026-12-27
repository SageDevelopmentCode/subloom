// Kept only in memory. It joins a save on one screen to the row that lights up on the next.
let changed = new Set<string>();

/** Names the rows a save just changed. */
export function markChanged(names: readonly string[]) {
  changed = new Set(names);
}

/** True once for each name. */
export function takeChanged(name: string): boolean {
  return changed.delete(name);
}
