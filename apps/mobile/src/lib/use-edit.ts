import { router, useNavigation, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';

import type { Account } from '@/lib/account';
import { haptics } from '@/lib/haptics';
import { markChanged } from '@/lib/just-changed';
import { dueMoments } from '@/lib/moments';
import { seenMoments } from '@/lib/moments-seen';
import { useStep } from '@/lib/use-step';

/** Long enough to see the check, short enough not to wait for it. */
const CHECK = 420;

/**
 * Changing one part of the profile. `saved` is what the server has. It asks before losing changes,
 * shows that they are saved, and goes back to where the change can be seen.
 *
 * `start` fills in answers for them without counting as a change. `also` is true when something outside
 * the answers has changed, such as a photo.
 */
export function useEdit<T extends object>(saved: T, { start, also = false }: { start?: Partial<T>; also?: boolean } = {}) {
  const [values, setValues] = useState({ ...saved, ...start });
  // Two changes can come before the screen is drawn again. The second must not undo the first.
  const newest = useRef(values);
  const dirty = also || !same(values, { ...saved, ...start });
  const { account, saving, problem, setProblem, save: step } = useStep();
  const navigation = useNavigation();
  // What the button says once it worked, until the screen closes.
  const [done, setDone] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Someone who was signed out has nothing left to save.
  usePreventRemove(dirty && !done && !leaving && !!account, ({ repeat }) => {
    Alert.alert('Leave without saving?', 'Your changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  function change(patch: Partial<T>) {
    newest.current = { ...newest.current, ...patch };
    setValues(newest.current);
  }

  /**
   * `rows` are the ones that light up afterward. `work` can return the name of one more, such as a new
   * row. Give `words` for something other than saving the form, which then runs without any changes.
   */
  async function save(rows: string[], work: (account: Account) => Promise<string | void | false>, words?: string) {
    // Nothing to send, so Save only closes the screen.
    if (!dirty && !words) return navigation.isFocused() ? router.back() : undefined;
    const names = [...rows];
    await step(
      async (current) => {
        const name = await work(current);
        if (name === false) return false;
        if (name) names.push(name);
      },
      (latest) => {
        setDone(words ?? 'Saved');
        markChanged(names);
        haptics.press();
        AccessibilityInfo.announceForAccessibility(words ?? 'Saved');
        // The garden is on My profile, so a flower about to open is worth going there for.
        const celebrate = dueMoments(latest, seenMoments(latest.profile.id)).length > 0;
        setTimeout(() => {
          // They may have gone back by themselves already.
          if (!navigation.isFocused()) return;
          if (celebrate) router.dismissTo('/home');
          else router.back();
        }, CHECK);
      }
    );
  }

  return { account, values, change, dirty, saving, done, problem, setProblem, save };
}

/** Whether two sets of answers are the same, in whatever order the choices were tapped. */
export function same(a: unknown, b: unknown): boolean {
  const sorted = (_key: string, value: unknown) => (Array.isArray(value) ? [...value].sort() : value);
  return JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
}
