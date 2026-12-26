'use client';

import { useState } from 'react';

import { TextButton } from '@/components/ui/button';

import styles from './review.module.css';

type FileViewProps = { file: { id: string; isPdf: boolean } | undefined; label: string; tall?: boolean };

/** A paper or photo, with a way to turn it and to see it full size. */
export function FileView({ file, label, tall }: FileViewProps) {
  const [turns, setTurns] = useState(0);
  const [big, setBig] = useState(false);
  const [failed, setFailed] = useState(false);
  const frame = `${styles.frame} ${tall ? styles.tall : ''}`;

  if (!file || failed) {
    return (
      <figure className={styles.file}>
        <div className={`${frame} ${styles.missing}`}>{failed ? 'This file did not open' : 'No file'}</div>
        <figcaption>{label}</figcaption>
      </figure>
    );
  }

  const url = `/files/${file.id}`;
  return (
    <figure className={styles.file}>
      {file.isPdf ? (
        <iframe className={frame} src={url} title={label} />
      ) : (
        <div className={`${frame} ${big ? styles.big : ''}`} tabIndex={big ? 0 : undefined}>
          <img src={url} alt={label} style={{ rotate: `${turns * 90}deg` }} onError={() => setFailed(true)} />
        </div>
      )}
      <figcaption>
        {label}
        <span className={styles.tools}>
          {!file.isPdf && (
            <>
              <TextButton onClick={() => setTurns(turns + 1)} aria-label={`Turn ${label}`}>
                Turn
              </TextButton>
              <TextButton onClick={() => setBig(!big)} aria-pressed={big} aria-label={`Zoom ${label}`}>
                {big ? 'Fit' : 'Zoom'}
              </TextButton>
            </>
          )}
          <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${label} in a new tab`}>
            Open
          </a>
        </span>
      </figcaption>
    </figure>
  );
}
