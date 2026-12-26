import { useId, type ComponentProps } from 'react';

import styles from './ui.module.css';

type FieldProps = Omit<ComponentProps<'input'>, 'className' | 'id'> & { label: string; code?: boolean };

export function Field({ label, code, ...rest }: FieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={`${styles.input} ${code ? styles.code : ''}`}
        {...(code && { inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '[0-9 ]*', maxLength: 7 })}
        {...rest}
      />
    </div>
  );
}

export function TextArea({ label, note, ...rest }: Omit<ComponentProps<'textarea'>, 'className' | 'id'> & { label: string; note?: string }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <textarea id={id} className={`${styles.input} ${styles.area}`} aria-describedby={note ? `${id}-note` : undefined} {...rest} />
      {note && (
        <p id={`${id}-note`} className="muted">
          {note}
        </p>
      )}
    </div>
  );
}
