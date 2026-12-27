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

/** Whether this sub has already seen their week fill in on "You are in". */
export function welcomed(userId: string) {
  return globalThis.localStorage?.getItem(`welcomed:${userId}`) === 'yes';
}

export function markWelcomed(userId: string) {
  globalThis.localStorage?.setItem(`welcomed:${userId}`, 'yes');
}
