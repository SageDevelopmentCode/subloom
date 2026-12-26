import 'expo-sqlite/localStorage/install';

// Not one of the school drafts, so signing out doesn't bring the long opening back.
const KEY = 'opening-seen';

/** Whether this phone has already played the whole opening. */
export function openingSeen() {
  return globalThis.localStorage?.getItem(KEY) === 'yes';
}

export function markOpeningSeen() {
  globalThis.localStorage?.setItem(KEY, 'yes');
}
