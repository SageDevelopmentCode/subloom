import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  againWords, atTime, canAnswerMark, claimed, comingWords, doneWords, isBig, markAnswers, markWords, placeInRow, schoolPhase, settled, shortTime, spanWords, starWords, subPhase, tapped, timeOf, timesAround, toCount,
  withTap, type Mark, type Times,
} from '@/lib/on-shift';
import { dayNews } from '@/lib/shift-news';
import { needsSub, subLine, toAnswer, type SubDay } from '@/lib/shifts';

const AUSTIN = -360;
/** Thursday, January 28, 2027, on the clock in Austin. */
const at = (time: string) => `2027-01-28T${String(Number(time.slice(0, 2)) + 6).padStart(2, '0')}${time.slice(2)}:00.000Z`;
const when = (time: string) => Date.parse(at(time));

const times = (more: Partial<Times> = {}): Times => ({
  due_at: at('08:00'), sure_at: null, on_way: null, on_way_at: null, in_at: null, in_by: null, out_at: null, fixed: false, went: null, note: null, told_late_at: null, state: 'open', said_in: null, said_out: null,
  said_words: null, said_at: null, sub_words: null, sub_said_at: null, final_in: null, final_out: null, agreed_by: null, ...more,
});
const booked = (more: Partial<Times> = {}) => ({ status: 'booked', starts_at: at('08:00'), ends_at: at('15:00'), times: times(more) });
const day = (more: Partial<Times> = {}): SubDay => ({
  ...booked(more), id: 'x', cover_id: 'c', match_id: 'm', school: 'Little Oak', city: 'Austin', day: '2027-01-28', offset: AUSTIN, rate: 25, arrive: null, has_plan: true, review: null, their_review: null, can_review: false,
} as SubDay);
const mark = (more: Partial<Mark> = {}): Mark => ({
  id: 'k', shift_id: 'x', kind: 'no_show', name: 'Sam', school: 'Little Oak', day: '2027-01-28', starts_at: at('08:00'), ends_at: at('15:00'), offset: AUSTIN, made_at: at('08:10'), short: true, counted: true, answer: null,
  answer_by: '2027-01-30T14:10:00Z', counts: false, with_team: false, settled: null, ...more,
});

test('a day goes from booked to done for the sub', () => {
  assert.equal(subPhase(booked(), when('07:29')), 'before');
  assert.equal(subPhase(booked(), when('07:30')), 'soon');
  assert.equal(subPhase(booked({ in_at: at('07:56') }), when('09:00')), 'on');
  assert.equal(subPhase(booked({ in_at: at('07:56') }), when('16:00')), 'on');
  assert.equal(subPhase(booked({ in_at: at('07:56') }), when('17:59') + 3_600_000 * 2), 'forgot');
  assert.equal(subPhase(booked(), when('15:00')), 'forgot');
  assert.equal(subPhase(booked({ in_at: at('07:56'), out_at: at('15:04') }), when('15:05')), 'done');
  assert.equal(subPhase(booked({ state: 'missed' }), when('16:00')), 'done');
  assert.equal(subPhase({ ...booked(), status: 'cancelled' }, when('07:30')), 'off');
});

test('the school hears about someone late after ten minutes, and later when they said so', () => {
  assert.equal(schoolPhase(booked(), when('08:09')), 'coming');
  assert.equal(schoolPhase(booked(), when('08:10')), 'missing');
  assert.equal(schoolPhase(booked({ due_at: at('08:20'), on_way: 'late_20' }), when('08:29')), 'coming');
  assert.equal(schoolPhase(booked({ in_at: at('08:05') }), when('08:30')), 'here');
  assert.equal(schoolPhase(booked({ in_at: at('08:05') }), when('15:00')), 'check');
  // They left early, with the class picked up.
  assert.equal(schoolPhase(booked({ in_at: at('08:05'), out_at: at('12:00') }), when('12:01')), 'check');
  assert.equal(schoolPhase(booked({ state: 'answered' }), when('16:00')), 'answered');
});

test('what the school reads while it waits', () => {
  assert.equal(comingWords(times(), 'Sam', AUSTIN, when('07:00')), null);
  assert.equal(comingWords(times({ sure_at: at('06:00') }), 'Sam', AUSTIN, when('07:00')), 'Sam confirmed for the day');
  assert.equal(comingWords(times({ on_way: 'almost' }), 'Sam', AUSTIN, when('07:50')), 'Sam is almost there');
  assert.equal(comingWords(times({ on_way: 'late_10', due_at: at('08:10') }), 'Sam', AUSTIN, when('07:50')), 'Running late, about 8:10');
  assert.equal(comingWords(times(), 'Sam', AUSTIN, when('08:04')), 'Due at 8:00. No clock in yet');
});

test('hours', () => {
  assert.equal(shortTime(at('12:05'), AUSTIN), '12:05');
  assert.deepEqual(claimed(booked()), { from: at('08:00'), to: at('15:00') });
  assert.equal(spanWords(claimed(booked({ in_at: at('07:56'), out_at: at('15:04') })), AUSTIN), '7:56 to 3:04');
  assert.equal(settled(times({ final_in: at('08:00'), final_out: at('15:00') })), null);
  assert.deepEqual(settled(times({ state: 'agreed', final_in: at('08:00'), final_out: at('15:00') })), { from: at('08:00'), to: at('15:00') });
});

test('times to pick from hold the exact one and never the future', () => {
  assert.equal(timeOf(at('07:56'), AUSTIN), '07:56');
  assert.equal(atTime('2027-01-28', '07:56', AUSTIN), at('07:56'));
  const list = timesAround(at('07:56'), AUSTIN, when('08:07'), 10, 60);
  assert.deepEqual(list, ['07:50', '07:55', '07:56', '08:00', '08:05']);
});

test('a tap without a connection shows at once and is only kept once', () => {
  const first = withTap([], { shift: 'x', in_at: at('07:56') });
  assert.deepEqual(withTap(first, { shift: 'x', in_at: at('08:30') }), first);
  const both = withTap(first, { shift: 'x', out: { at: at('15:04'), came_in: null, went: 'good', note: '' } });
  assert.equal(both.length, 1);
  assert.equal(both[0].in_at, at('07:56'));
  const seen = tapped(day(), both);
  assert.equal(seen.times!.in_at, at('07:56'));
  assert.equal(seen.times!.out_at, at('15:04'));
  assert.equal(subPhase(seen, when('15:05')), 'done');
  // The server knows better once it has it.
  assert.equal(tapped(day({ in_at: at('07:50') }), first).times!.in_at, at('07:50'));
  assert.equal(tapped({ ...day(), id: 'other' }, both).times!.in_at, null);
});

test('what the sub has to do', () => {
  assert.equal(subLine(day(), when('07:40')), 'You can clock in now');
  assert.equal(subLine(day({ state: 'changed' }), when('16:00')), 'Your hours were changed');
  assert.equal(needsSub(day(), when('07:00')), false);
  assert.equal(needsSub(day({ state: 'unknown' }), when('16:00')), false);
  const mine = { offset: null, asks: [], days: [day({ state: 'changed' })], marks: [mark()] } as const;
  assert.equal(toAnswer({ ...mine, asks: [], days: [...mine.days], marks: [...mine.marks] }, when('16:00')), 2);
  const news = dayNews({ schoolDays: null, asks: null, subDays: [...mine.days], marks: [...mine.marks] }, [], when('16:00'));
  assert.deepEqual(news.map(({ href }) => href), ['/day/x/hours', '/day/mark/k']);
});

test('marks', () => {
  assert.equal(toCount([mark()]), undefined);
  assert.equal(toCount([mark({ kind: 'cancel', counted: null })])?.id, 'k');
  assert.equal(toCount([mark({ kind: 'cancel', counted: null, short: false })]), undefined);
  assert.equal(canAnswerMark(mark(), when('09:00')), true);
  assert.equal(canAnswerMark(mark({ answer: 'right' }), when('09:00')), false);
  assert.equal(canAnswerMark(mark(), Date.parse('2027-01-30T14:10:00Z')), false);
  assert.equal(markWords(mark()), 'Sam did not come. Sam can still answer');
  assert.equal(markWords(mark({ kind: 'cancel', counted: false })), 'Sam cancelled. It does not count');
  // Nobody can say they were there on a day they cancelled.
  assert.ok(!markAnswers('cancel').some(({ value }) => value === 'was_there'));
});

test('the words of the moment, and which days are big', () => {
  assert.deepEqual([1, 2, 10, 24, 25, 26].filter(isBig), [1, 10, 25]);
  assert.equal(doneWords(1, 'Sam Rivera').line, 'The first flower in your row.');
  assert.equal(doneWords(3, 'Sam Rivera').title, 'Well done, Sam!');
  assert.equal(doneWords(3, null).title, 'Well done!');
  assert.equal(starWords({ stars: 4.75, count: 4 }), '4.8 · 4 reviews');
  assert.equal(againWords({ again: 3, count: 4 }), '3 of 4 would go back');
});

test('each day keeps its own flower', () => {
  const row = (id: string, starts_at: string, more: Partial<Times> = {}) => ({ id, starts_at, times: times({ out_at: at('15:00'), ...more }) });
  const days = [row('a', '2027-01-25'), row('c', '2027-01-27'), row('b', '2027-01-26', { state: 'missed' }), row('d', '2027-01-28', { out_at: null })];
  assert.equal(placeInRow(days, 12, 'c'), 11);
  assert.equal(placeInRow(days, 12, 'a'), 10);
  assert.equal(placeInRow(days, 12, 'b'), null);
  assert.equal(placeInRow(days, 12, 'd'), null);
});
