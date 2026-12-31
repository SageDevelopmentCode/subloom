'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';

import review from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Badge, Card, Notice, Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { dueWords, formatDay, formatTime } from '@/lib/format';
import { alikeWords, ASKS, MESSAGE_MAX, reasonOf } from '@/lib/review';
import type { Safety } from '@/lib/safety';
import { endPause, pausePerson, settleAsk, tellPaused } from '@/lib/safety-actions';

import styles from './safety.module.css';
import { TheirSide } from './their-side';

type SafetyCardProps = {
  about: string;
  /** What they are called in a sentence. */
  name: string;
  status: string;
  phone: { href: string; text: string } | null;
  safety: Safety;
};
type Doing = 'pause' | 'tell' | 'back';

/** Our pause of one school or sub, what they asked us, and what we know. Nothing at all when there is nothing. */
export function SafetyCard({ about, name, status, phone, safety }: SafetyCardProps) {
  const [doing, setDoing] = useState<Doing | null>(null);
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const pause = safety.pause?.ended_at ? null : safety.pause;
  const approved = status === 'approved';
  const open = pause && safety.reports.find((one) => one.id === pause.report_id && one.open);
  const due = pause && dueWords({ what: 'Decide', by: pause.decide_by });
  // Only when they are new. Later it is known already.
  const alike = approved ? [] : safety.alike;
  if (!approved && safety.asks.length === 0 && alike.length === 0 && safety.reports.length === 0) return null;

  const ask = (next: Doing | null) => {
    setDoing(next);
    setProblem(null);
    setWords(next === 'back' ? 'Thank you for waiting. We looked into it, and you can use Subloom again.' : '');
  };
  const run = (work: () => Promise<string | null>) => {
    setProblem(null);
    start(async () => {
      const wrong = await work();
      setProblem(wrong);
      if (!wrong) setDoing(null);
    });
  };

  return (
    <Card id="safety" className={styles.top}>
      <h2>
        Safety {pause && <Badge tone="fix">Paused by us</Badge>} {due && <Badge tone={due.tone}>{due.label}</Badge>}
      </h2>

      {alike.map((one) => (
        <Notice key={one.at} icon="alert">
          May be someone we {one.why === 'off' ? 'took off' : 'paused'} on {formatDay(one.at)}. {alikeWords(one.same)}. Two people can share a name, so call them before you decide.
        </Notice>
      ))}

      {safety.asks.map((one) => (
        <div key={one.id} className={styles.side}>
          <p>
            <Badge tone="wait">{ASKS[one.kind]}</Badge> <span className="muted">{formatTime(one.at)}</span> {phone && <a href={phone.href}>{phone.text}</a>}
          </p>
          {one.words && <p className={`${styles.words} ${styles.theirs}`}>{one.words}</p>}
          <Button busy={busy} busyLabel="Saving" onClick={() => run(() => settleAsk(one.id))}>
            I dealt with this
          </Button>
        </div>
      ))}

      {pause && (
        <>
          <p className="muted">
            Since {formatTime(pause.at)}, {pause.by_team ? 'by the team' : 'because of a report about danger'}. {pause.off > 0 && `${pause.off} booked ${pause.off === 1 ? 'day is' : 'days are'} off. `}
            {pause.here && `${name} is still at work today. Call the school.`}
          </p>
          <TheirSide pause={pause} name={name} phone={phone} />
        </>
      )}

      {safety.reports.length > 0 && (
        <div>
          <p className="muted">Reports about {name}</p>
          <ul className={styles.others}>
            {safety.reports.map((one) => (
              <li key={one.id}>
                <Link href={`/reports/${one.id}`}>{reasonOf(one.reason).label}</Link> <span className="muted">{formatDay(one.at)}</span> {one.open && <Badge tone="fix">Open</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {doing && (
        <TextArea
          label={doing === 'tell' ? `Message to ${name}` : `Message to ${name}, if you want one`}
          note="They read this in the app. Never say who told us, or which day it was."
          value={words}
          rows={3}
          maxLength={MESSAGE_MAX}
          autoFocus
          onChange={(event) => setWords(event.target.value)}
        />
      )}
      {doing === 'pause' && (
        <Notice icon="pause">
          {name} cannot use Subloom until you decide. Booked days in the next 3 days go to someone else, and never count against them. We promise an answer in 3 days.
        </Notice>
      )}
      {problem && <Problem>{problem}</Problem>}

      {approved && (
        <div className={review.buttons}>
          {doing ? (
            <>
              <Button
                kind="primary"
                busy={busy}
                busyLabel="Saving"
                disabled={doing === 'tell' && !words.trim()}
                onClick={() => run(() => (doing === 'pause' ? pausePerson(about, words) : doing === 'tell' ? tellPaused(pause!.id, words) : endPause(pause!.id, words)))}>
                {doing === 'pause' ? `Pause ${name}` : doing === 'tell' ? 'Send' : `Let ${name} back`}
              </Button>
              <Button disabled={busy} onClick={() => ask(null)}>
                Back
              </Button>
            </>
          ) : pause ? (
            <>
              {/* With a report open, both sides hear from there. */}
              {!open && (
                <Button kind="primary" onClick={() => ask('back')}>
                  Let {name} back
                </Button>
              )}
              <Button onClick={() => ask('tell')}>Write to {name}</Button>
              {open && <p className="muted">Decide on the report, so both of them hear about it.</p>}
            </>
          ) : (
            <Button onClick={() => ask('pause')}>Pause {name}</Button>
          )}
        </div>
      )}
    </Card>
  );
}
