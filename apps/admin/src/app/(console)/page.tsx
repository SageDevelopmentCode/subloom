import type { Metadata } from 'next';
import Link from 'next/link';

import { BenchScene } from '@/components/art/bench-scene';
import { WateringScene } from '@/components/art/watering-scene';
import { Badge } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { LinkSpinner } from '@/components/ui/spinner';
import { count, dueWords, howLong, isLate } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';
import { isFirst, listWaiting, type Waiting } from '@/lib/todo';
import { Tints } from '@mobile/constants/theme';

import styles from './todo.module.css';

export const metadata: Metadata = { title: 'To do today' };

export default async function TodoPage() {
  await requireAdmin();
  const waiting = await listWaiting();
  const late = waiting.filter(isFirst);
  const onTime = waiting.filter((one) => !isFirst(one));

  return (
    <>
      <header className={styles.hero}>
        <div className={styles.words}>
          <h1>To do today</h1>
          <p>{waiting.length > 0 ? `${count(waiting.length, 'thing')} waiting for you` : 'All done. No one is waiting.'}</p>
        </div>
        <div className={styles.scene} aria-hidden="true">
          {/* The hills of the scene, carried on to the left edge. */}
          <svg viewBox="0 0 400 150" preserveAspectRatio="none">
            <path d="M0 104C130 80 270 163 400 119V150H0z" fill="#BFDDB4" />
            <path d="M0 126C130 108 270 154 400 133V150H0z" fill="#A3CC8C" />
            <path d="M0 139C130 128 270 156 400 142V150H0z" fill="#8ABD76" />
          </svg>
          <WateringScene />
        </div>
      </header>

      {waiting.length === 0 && (
        <div className={styles.empty}>
          <BenchScene />
          <p>New sign-ups and credentials show up here.</p>
        </div>
      )}
      {late.length > 0 && <Group title="First" waiting={late} />}
      {onTime.length > 0 && <Group title={late.length > 0 ? 'Then' : 'Check'} waiting={onTime} />}
    </>
  );
}

function Group({ title, waiting }: { title: string; waiting: Waiting[] }) {
  return (
    <section className={styles.group}>
      <h2>{title}</h2>
      <ul className={styles.list}>
        {waiting.map((one, index) => {
          const tint = Tints[index % Tints.length];
          const due = one.due && dueWords(one.due);
          return (
            <li key={one.key}>
              <Link href={one.href} className={styles.row}>
                <span className={styles.icon} style={{ background: tint.bg, color: tint.ink }}>
                  <Icon name={one.icon} size={25} />
                </span>
                <span className={styles.who}>
                  <strong>{one.name}</strong>
                  <span className="muted">{one.about}</span>
                </span>
                <span className={styles.tags}>
                  {one.urgent && <Badge tone="fix">{one.urgent}</Badge>}
                  {one.again && <Badge tone="idle">Sent again</Badge>}
                  {one.byVideo && <Badge tone="idle">Video call</Badge>}
                  {due ? (
                    <Badge tone={due.tone}>{due.label}</Badge>
                  ) : (
                    <Badge tone={isLate(one.since) ? 'fix' : 'wait'}>
                      {isLate(one.since) ? 'Late · ' : 'Waiting '}
                      {howLong(one.since)}
                    </Badge>
                  )}
                </span>
                <span className={styles.go}>
                  <LinkSpinner size={22}>
                    <Icon name="forward" />
                  </LinkSpinner>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
