import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  benchWords, callOrder, changedOrders, checkEnds, checkState, findButton, move, onBench, ordersOf, readyBench, renewals, renewBy, standing,
} from '@/lib/bench';
import type { KnownInvite } from '@/lib/bench-api';
import { knownState } from '@/lib/known';
import type { Match } from '@/lib/match';
import { monthName } from '@/lib/month';
import { buttonOf, KNOWN_STEPS, nextOf, STEPS, stepsDone, stepsOf } from '@/lib/steps';
import type { Day } from '@/lib/week';

const TODAY = '2027-01-12';
const NOW = new Date(2027, 0, 12, 12, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

type Some = { finished?: string | null; paused?: boolean; days?: Day[]; order?: Partial<Record<Day, number>>; joined?: number };

/** Someone on the bench. Whoever joined longest ago comes first. */
const on = (id: string, { finished = '2026-12-01', paused = false, days = ['mon'], order = {}, joined = 1 }: Some = {}): Match =>
  ({
    id,
    status: 'bench',
    days: ['mon'],
    benched_at: ago(joined),
    check: { ordered_at: null, company: 'Clear', finished_on: finished, saved_at: ago(joined) },
    bench: { paused_at: paused ? ago(0) : null, note: null, order },
    sub: { id: `sub-${id}`, name: id, rate: 25, mornings: days, afternoons: [] },
    school: null,
  }) as unknown as Match;

test('a check lasts a year, and the bench warns 30 days before', () => {
  assert.equal(checkEnds('2026-01-12'), '2027-01-12');
  assert.equal(checkEnds('2028-02-29'), '2029-02-28');
  const states: [string | null, string][] = [
    ['2026-12-01', 'good'],
    ['2026-02-12', 'good'], // 31 days left
    ['2026-02-11', 'due'], // 30
    ['2026-01-13', 'due'], // the last day
    ['2026-01-12', 'ran_out'],
    [null, 'ran_out'],
  ];
  for (const [finished, state] of states) assert.equal(checkState(on('a', { finished }), TODAY), state, `${finished}`);
  // The last day it counts, not the first one it doesn't.
  assert.equal(renewBy('2026-01-17', TODAY), 'Jan 16');
  assert.equal(renewBy('2027-01-11', TODAY), 'Jan 10, 2028');
  // Soon is soon, also over New Year.
  assert.equal(renewBy('2026-01-17', '2026-12-28'), 'Jan 16');
});

test('only who can be asked covers a day', () => {
  const list = [on('ruth', { joined: 4 }), on('sam', { finished: '2026-01-20', joined: 3 }), on('dana', { finished: '2026-01-02', joined: 2 }), on('omar', { paused: true, finished: '2026-01-02', joined: 1 })];
  assert.deepEqual(list.map((one) => standing(one, TODAY)), ['ready', 'due', 'ran_out', 'paused']);
  assert.deepEqual(readyBench(list, TODAY).map(({ name }) => name), ['ruth', 'sam']);
  // Who ran out comes before who will, and someone paused can wait.
  assert.deepEqual(renewals(list, TODAY).map(({ id }) => id), ['dana', 'sam']);
});

test('the bench counts everyone, and says it when some can not be asked', () => {
  assert.deepEqual(benchWords(4, 2, true), { title: '4 subs on your bench', line: '2 can be asked right now' });
  assert.deepEqual(benchWords(1, 0, true), { title: '1 sub on your bench', line: 'Nobody can be asked right now' });
  // It is not their first sub when everyone on the bench is paused.
  assert.equal(findButton([], true).label, 'Find more subs');
});

test('who gets asked first: their own order, then whoever joined first', () => {
  const list = [
    on('new', { joined: 1 }),
    on('second', { joined: 5, order: { mon: 2 } }),
    on('first', { joined: 2, order: { mon: 1 } }),
    on('older', { joined: 4 }),
    on('friday', { joined: 9, days: ['fri'] }),
  ];
  assert.deepEqual(callOrder(list, 'mon').map(({ id }) => id), ['first', 'second', 'older', 'new']);
  assert.deepEqual(callOrder(list, 'wed'), []);
  assert.equal(onBench(list)[0].id, 'friday');

  assert.deepEqual(move(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(move(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  const saved = ordersOf(list);
  assert.deepEqual(changedOrders(saved, saved), {});
  const now = { ...saved, mon: move(saved.mon, 3, 0) };
  assert.deepEqual(changedOrders(saved, now), { mon: ['new', 'first', 'second', 'older'] });
  // Back where it was is no change.
  assert.deepEqual(changedOrders(saved, { ...now, mon: move(now.mon, 0, 3) }), {});
});

test('someone they know skips the interview and the visit, and never the check', () => {
  const sub = { id: 's', name: 'Walt B.', rate: 25, mornings: [], afternoons: [] };
  const known = (change: Partial<Match> = {}) => ({ id: 'm', status: 'talking', days: [], sub, school: null, known: true, answered_at: ago(1), ...change }) as unknown as Match;
  const check = { ordered_at: ago(1), company: null, finished_on: null, saved_at: null };
  const saved = { ordered_at: null, company: 'Clear', finished_on: '2026-12-01', saved_at: ago(1) };
  assert.deepEqual(stepsOf(known()), KNOWN_STEPS);
  assert.deepEqual(stepsOf(known({ known: false })), STEPS);
  const steps: [Partial<Match>, string, string, number][] = [
    [{}, 'order', 'Start', 1],
    [{ check }, 'running', 'Save result', 1],
    [{ check: saved }, 'hire', 'Finish up', 2],
  ];
  for (const [change, kind, label, done] of steps) {
    assert.equal(nextOf(known(change), NOW)!.kind, kind);
    assert.equal(buttonOf(known(change), NOW)!.label, label);
    assert.equal(stepsDone(known(change)), done);
  }
  assert.equal(stepsDone(known({ status: 'bench' })), KNOWN_STEPS.length);
});

test('an invite by email: what can be done about it', () => {
  const invite = (change: Partial<KnownInvite>) => ({ id: 'i', emailed_at: ago(1), reminded_at: null, expires_at: ago(-29), ...change }) as KnownInvite;
  assert.deepEqual(knownState(invite({}), NOW), { line: '29 days left to answer', again: null });
  assert.equal(knownState(invite({ emailed_at: ago(3) }), NOW).again, 'remind');
  assert.equal(knownState(invite({ emailed_at: ago(5), reminded_at: ago(1) }), NOW).again, null);
  assert.equal(knownState(invite({ emailed_at: null }), NOW).again, 'send');
  assert.match(knownState(invite({ expires_at: ago(-0.2) }), NOW).line, /1 day left/);
});

test('when they joined', () => {
  assert.equal(monthName(new Date(2026, 7, 3).toISOString(), TODAY), 'August 2026');
  assert.equal(monthName(new Date(2027, 0, 3).toISOString(), TODAY), 'January');
});
