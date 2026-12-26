'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { useFormStatus } from 'react-dom';

import { useSettled } from '@mobile/lib/use-settled';

import { LinkSpinner, Spinner } from './spinner';
import styles from './ui.module.css';

type Kind = 'primary' | 'secondary' | 'danger' | 'quiet';
type Look = { kind?: Kind; wide?: boolean };
type ButtonProps = Look & {
  /** Blocks more presses straight away. The spinner waits a moment, so quick work doesn't flicker. */
  busy?: boolean;
  busyLabel?: string;
} & Omit<ComponentProps<'button'>, 'className'>;

function look({ kind = 'secondary', wide }: Look) {
  if (kind === 'quiet') return styles.link;
  return [styles.button, kind !== 'secondary' && styles[kind], wide && styles.wide].filter(Boolean).join(' ');
}

/** Sinks onto its own shadow when pressed. `quiet` is an underlined choice with less weight. */
export function Button({ kind, wide, type = 'button', busy = false, busyLabel, disabled, children, ...rest }: ButtonProps) {
  const showBusy = useSettled(busy);
  return (
    <button type={type} className={look({ kind, wide })} disabled={busy || disabled} aria-busy={busy || undefined} {...rest}>
      {showBusy && <Spinner />}
      {busyLabel ? <span aria-live="polite">{showBusy ? busyLabel : children}</span> : children}
    </button>
  );
}

/**
 * Sends the form it is in, and knows by itself when that is happening.
 * With two in one form, give both a `name` and a `value`, so only the pressed one spins.
 */
export function SubmitButton({ name, value, disabled, ...rest }: Omit<ButtonProps, 'type' | 'busy'>) {
  const { pending, data } = useFormStatus();
  const pressed = pending && (!name || data?.get(name) === value);
  return <Button type="submit" name={name} value={value} busy={pressed} disabled={pending || disabled} {...rest} />;
}

export function ButtonLink({ kind, wide, children, ...rest }: Look & Omit<ComponentProps<typeof Link>, 'className'>) {
  return (
    <Link className={look({ kind, wide })} {...rest}>
      <LinkSpinner />
      {children}
    </Link>
  );
}

/** A quiet choice. */
export function TextButton(props: Omit<ButtonProps, 'kind' | 'wide'>) {
  return <Button kind="quiet" {...props} />;
}
