import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayNews } from '@/lib/shift-news';
import {
  askingWords, askTitle, byWords, canAnswer, clockAt, coveredKey, dayLine, daysWith, daysWords, dayWords, familiesMessage, hoursWords, inGroups, needsAnswer, nextStepTime, payWords, schoolDays,
  sumWords, timeLeft, todayAt, weekOf, whoWords, type Ask, type InLine, type SchoolDay,
} from '@/lib/shifts';

/** Thursday, January 28, 2027, 5:43 in the morning in Austin. */
const NOW = Date.parse('2027-01-28T11:43:00Z');
const AUSTIN = -360;
const NONE = { subDays: null, marks: [] };

const line = (name: string, state: InLine['state'], more: Partial<InLine> = {}): InLine => ({ match_id: name, name: `${name} Rivera`, state, asked_at: null, answered_at: null, answer_by: null, ...more });
const day = (more: Partial<SchoolDay> = {}): SchoolDay => ({
  id: 'x', cover_id: 'c', day: '2027-01-28', starts_at: '2027-01-28T14:00:00Z', ends_at: '2027-01-28T21:00:00Z', offset: AUSTIN, status: 'asking',
  teacher: { id: 't', name: 'Ms. Rivera', room: 'Maple Room' }, has_plan: true, cover_days: 1, split: false, match_id: null, name: null, rate: null, booked_at: null, asked_at: null, offer: null,
  plan_b: null, cancelled_at: null, nobody_at: null, quiet_until: null, line: [], times: null, review: null, their_review: null, can_review: false, marks: [], ...more,
});
const ask = (more: Partial<Ask> = {}): Ask => ({
  id: 'a', match_id: 'm', status: 'waiting', pace: 'today', rate: 25, asked_at: '2027-01-28T11:41:00Z', answer_by: '2027-01-28T11:51:00Z', school: 'Little Oak', city: 'Austin', miles: 4, age_min: 4, age_max: 9,
  offset: AUSTIN, why: null, steps: ['Circle'], days: [{ id: 'x', day: '2027-01-28', starts_at: '2027-01-28T14:00:00Z', ends_at: '2027-01-28T21:00:00Z', offset: AUSTIN, open: true }], ...more,
});

test('times are said on the clock of the school', () => {
  assert.equal(hoursWords(day()), '8:00 to 3:00');
  // El Paso is an hour behind Austin.
  assert.equal(hoursWords(day({ offset: -420 })), '7:00 to 2:00');
  assert.equal(clockAt('2027-01-28T18:05:00Z', AUSTIN), '12:05 PM');
  assert.equal(clockAt('2027-01-28T06:05:00Z', AUSTIN), '12:05 AM');
  // It is already Friday in London.
  assert.equal(todayAt(Date.parse('2027-01-29T03:00:00Z'), AUSTIN), '2027-01-28');
  assert.equal(byWords('2027-01-28T11:51:00Z', AUSTIN, NOW), '5:51 AM');
  assert.equal(byWords('2027-01-29T15:00:00Z', AUSTIN, NOW), 'tomorrow at 9:00 AM');
});

test('days in words', () => {
  assert.equal(dayWords('2027-01-28', '2027-01-28'), 'Today');
  assert.equal(dayWords('2027-01-29', '2027-01-28'), 'Tomorrow');
  assert.equal(dayWords('2027-02-01', '2027-01-28'), 'Mon, Feb 1');
  assert.equal(daysWords(['2027-01-28', '2027-01-29', '2027-02-01'], '2027-01-20'), 'Jan 28, 29 and Feb 1');
  assert.deepEqual(schoolDays('2027-01-29', 3), ['2027-01-29', '2027-02-01', '2027-02-02']);
  assert.deepEqual(schoolDays('2027-01-30', 1), ['2027-02-01']);
  assert.deepEqual(weekOf('2027-01-31'), ['2027-01-25', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29']);
});

test('time left never says less than there is', () => {
  assert.equal(timeLeft('2027-01-28T11:51:00Z', NOW), '8 min left');
  assert.equal(timeLeft('2027-01-28T11:43:01Z', NOW), 'Any moment');
  assert.equal(timeLeft('2027-01-28T11:53:01Z', NOW), '10 min left');
  assert.equal(timeLeft('2027-01-28T11:43:00Z', NOW), 'Any moment');
  assert.equal(timeLeft('2027-01-28T14:43:00Z', NOW), '3 hours left');
  assert.equal(timeLeft('2027-01-29T11:43:00Z', NOW), '1 day left');
});

test('pay follows the hours', () => {
  assert.equal(payWords(25, [day()]), '$175');
  assert.equal(sumWords(25, [day()]), '7 h at $25');
  assert.equal(sumWords(25, [day({ ends_at: '2027-01-28T17:15:00Z' })]), '3 h 15 min at $25');
  assert.equal(payWords(25, [day({ ends_at: '2027-01-28T17:30:00Z' })]), '$87.50');
});

test('what the school waits for', () => {
  const one = askingWords(day({ line: [line('Sam', 'waiting', { asked_at: '2027-01-28T11:41:00Z', answer_by: '2027-01-28T11:51:00Z' }), line('Ruth', 'next'), line('Omar', 'later')] }), NOW);
  assert.equal(one.title, 'Waiting on Sam');
  assert.equal(one.line, 'Asked at 5:41 AM. On hold for you.');
  assert.equal(one.then, 'No answer? We ask Ruth next');
  assert.equal(one.later, '1 more from 7:00');
  assert.equal(askingWords(day({ line: [line('Sam', 'waiting'), line('Ruth', 'waiting')] }), NOW).title, 'Waiting on Sam and Ruth');
  const night = askingWords(day({ quiet_until: '2027-01-28T13:00:00Z', line: [line('Sam', 'next')] }), NOW);
  assert.deepEqual([night.title, night.then], ['It is quiet time', 'Sam is first']);
});

test('who can be asked, in one line', () => {
  const nameOf = (id: string) => ({ a: 'Ruth Bennett', b: 'Sam Rivera' })[id];
  assert.deepEqual(whoWords({ line: [{ match_id: 'b', state: 'busy' }, { match_id: 'a', state: 'ok' }], any: 3 }, 1, nameOf), { first: 'Ruth first', count: '3 can be asked', none: false });
  assert.equal(whoWords({ line: [], any: 2 }, 2, nameOf).first, 'We split the days');
  assert.equal(whoWords({ line: [{ match_id: 'a', state: 'paused' }], any: 0 }, 1, nameOf).none, true);
});

test('what needs the school comes first', () => {
  const groups = inGroups([day({ id: '1', status: 'booked' }), day({ id: '2', status: 'nobody' }), day({ id: '3' }), day({ id: '4', status: 'cancelled' }), day({ id: '5', status: 'booked', ends_at: '2027-01-28T11:00:00Z' })], NOW);
  assert.deepEqual([groups.yours, groups.asking, groups.ready, groups.over].map((days) => days.map(({ id }) => id).join()), ['2', '3', '1', '5,4']);
  assert.equal(dayLine(day({ status: 'booked', name: 'Sam Rivera' }), NOW), 'Sam is coming');
});

test('a request can be answered while its day is open', () => {
  assert.ok(needsAnswer(ask()));
  assert.ok(!needsAnswer(ask({ status: 'no_answer' })));
  assert.ok(canAnswer(ask({ status: 'no_answer' })));
  assert.ok(!canAnswer(ask({ why: 'covered' })));
  assert.equal(askTitle(ask(), NOW), 'Can you cover today?');
});

test('news: no one free, a yes once, and who is asking', () => {
  const yes = { status: 'booked', match_id: 'm', name: 'Sam Rivera', booked_at: '2027-01-28T11:42:00Z' } as const;
  const days = [day({ id: '1', ...yes }), day({ id: '2', day: '2027-01-29', ...yes }), day({ id: '3', cover_id: 'd', status: 'nobody', nobody_at: '2027-01-28T11:42:00Z' })];
  assert.equal(daysWith(days, days[0]).length, 2);
  const asked = [day({ id: 'b', day: '2027-01-29' }), day({ id: 'a' }), day({ id: 'c', status: 'cancelled' }), day({ id: 'd', cover_id: 'other' })];
  assert.deepEqual(daysWith(asked, asked[1]).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(dayNews({ schoolDays: days, asks: null, ...NONE }, [], NOW).map(({ title }) => title), ['No one can cover today', 'Sam said yes!']);
  assert.deepEqual(dayNews({ schoolDays: days, asks: null, ...NONE }, [coveredKey(days[0])], NOW).map(({ kind }) => kind), ['nobody']);
  assert.equal(dayNews({ schoolDays: null, asks: [ask()], ...NONE }, [], NOW)[0].line, 'Little Oak · $175');
});

test('what families read has nothing about why', () => {
  assert.equal(familiesMessage(day({ status: 'handled', plan_b: 'join' }), '2027-01-28'), 'Hi families! Ms. Rivera is out today, so two rooms will learn together. Same times as always.');
});

test('a new step comes after the last one', () => {
  assert.equal(nextStepTime([], '08:00'), '08:00');
  assert.equal(nextStepTime([{ at: '10:15', what: 'Snack' }, { at: '09:00', what: 'Math' }], '08:00'), '11:00');
  assert.equal(nextStepTime([{ at: '19:00', what: 'Late' }], '08:00'), '19:00');
});
