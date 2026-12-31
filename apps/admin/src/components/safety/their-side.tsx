import { Badge } from '@/components/ui/card';
import { formatTime } from '@/lib/format';
import type { Pause } from '@/lib/safety';

import styles from './safety.module.css';

/** What we asked someone who is paused, and what they said. */
export function TheirSide({ pause, name, phone }: { pause: Pause; name: string; phone: { href: string; text: string } | null }) {
  return (
    <div className={styles.side}>
      {pause.question && (
        <div>
          <p className="muted">We wrote{pause.asked_at && `, ${formatTime(pause.asked_at)}`}</p>
          <p className={styles.words}>{pause.question}</p>
        </div>
      )}
      <div>
        <p className="muted">{pause.said_at ? `${name} wrote, ${formatTime(pause.said_at)}` : `${name} has not written yet`}</p>
        {pause.words && <p className={`${styles.words} ${styles.theirs}`}>{pause.words}</p>}
      </div>
      {pause.call_at && (
        <p>
          <Badge tone="wait">Asks us to call</Badge> {phone && <a href={phone.href}>{phone.text}</a>}
        </p>
      )}
    </div>
  );
}
