import { useState } from 'react';

import type { Check } from '@/lib/validate';

/**
 * Decides when an error may show. Leaving a filled-in field or pressing Continue can bring one up.
 * Typing never does: once the value changes, the old message goes,
 * and the field is judged again when the person leaves it.
 */
export function useErrors<Name extends string>(checks: Record<Name, Check>) {
  const [shown, setShown] = useState<Partial<Record<Name, string>>>({});
  const names = Object.keys(checks) as Name[];

  // Forget a message once it no longer applies, so it can't come back while they are still typing.
  if (names.some((name) => shown[name] && shown[name] !== checks[name])) {
    const rest = { ...shown };
    for (const name of names) if (rest[name] !== checks[name]) delete rest[name];
    setShown(rest);
  }

  return {
    error: (name: Name): Check => (shown[name] && shown[name] === checks[name] ? checks[name] : null),
    /** For onBlur. An empty field is left alone until Continue. */
    leave(name: Name, value: string) {
      const message = checks[name];
      if (value.trim() && message) setShown((all) => ({ ...all, [name]: message }));
    },
    /** For Continue. Shows every problem and returns the first, or null when all is well. */
    submit(): { name: Name; message: string } | null {
      const wrong = names.flatMap((name) => (checks[name] ? [{ name, message: checks[name] }] : []));
      setShown(Object.fromEntries(wrong.map(({ name, message }) => [name, message])) as typeof shown);
      return wrong[0] ?? null;
    },
  };
}
