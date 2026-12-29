import assert from 'node:assert/strict';
import { test } from 'node:test';

import { daysToFill, standing } from '@/lib/bench';
import { calendarWeeks, daysOff, daysOffWords, isFree } from '@/lib/days-off';
import { explain, isExpected } from '@/lib/errors';
import { askedFor, shortTimeLeft, type Match } from '@/lib/match';
import { matchNews, requestNews, yesIsNew, yesKey } from '@/lib/match-moments';
import type { SubView } from '@/lib/school-view';
import { aboutWords, askState, isWaiting, needsWords, needSpots, placeWords, sharedDays, weekIsFresh, withAsked, type BenchRequest, type SchoolCard } from '@/lib/schools';
import { stepsOf } from '@/lib/steps';
import { daysWords, type Day, type Week } from '@/lib/week';

/** A Tuesday at noon, on this computer's clock. */
const NOW = new Date(2027, 0, 12, 12, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(NOW + days * DAY).toISOString();

const week: Week = { mornings: ['mon', 'thu'], afternoons: ['fri'] };
const school = (change: Partial<SchoolCard> = {}): SchoolCard => ({
  id: 'oak', name: 'Oak Street', city: 'Austin', miles: 4, age_min: 4, age_max: 11, kid_count: '21-40', teaching_styles: ['projects'], needs: ['thu', 'fri', 'tue'], ask_again_at: null, ...change,
});
const request = (change: Partial<BenchRequest> = {}): BenchRequest => ({
  id: 'r', status: 'open', days: ['thu', 'fri'], rate: 25, created_at: at(-1), expires_at: at(6), match_id: null, sub: null, school: school(), ...change,
});
const dana = { id: 'dana', name: 'Dana C.' } as SubView;

test('half a day counts as a day they can cover', () => {
  assert.deepEqual(sharedDays(['fri', 'thu', 'tue'], week), ['thu', 'fri']);
  assert.deepEqual(needSpots(['tue', 'thu'], week).map(({ letter, how }) => `${letter} ${how}`), ['M none', 'T needed', 'W none', 'T both', 'F none']);
});

test('a school in one line', () => {
  assert.equal(placeWords(school()), 'Austin · about 4 miles away');
  assert.equal(placeWords(school({ miles: 1, city: null })), 'about 1 mile away');
  assert.equal(aboutWords(school()), 'Ages 4 to 11 · 21 to 40 kids · Projects');
  assert.equal(needsWords(['tue', 'fri']), 'They need Tuesdays and Fridays');
  assert.equal(needsWords([]), 'They are not looking right now');
  assert.equal(daysWords(['mon', 'tue', 'wed', 'thu', 'fri']), 'every weekday');
});

test('there is one thing to do about each school', () => {
  const kind = (card: SchoolCard, asked: BenchRequest[] = [], free = week) => askState(card, asked, free, NOW).kind;
  assert.deepEqual(askState(school(), [], week, NOW), { kind: 'ask', days: ['thu', 'fri'] });
  assert.equal(kind(school(), [request()]), 'asked');
  assert.equal(kind(school({ needs: ['wed'] })), 'no_days');
  // Someone else's school says nothing about this one.
  assert.equal(kind(school({ id: 'fern' }), [request()]), 'ask');
  // Taken back once, so they may ask again.
  assert.equal(kind(school(), [request({ status: 'taken_back' })]), 'ask');
  assert.equal(kind(school({ ask_again_at: at(-1) }), [request({ status: 'declined' })]), 'ask');
});

test('why they have to wait', () => {
  const later = school({ ask_again_at: at(20) });
  const why = (status: BenchRequest['status'], change: Partial<BenchRequest> = {}) => {
    const state = askState(later, [request({ status, ...change })], week, NOW);
    return state.kind === 'later' && state.why;
  };
  assert.equal(why('declined'), 'no');
  assert.equal(why('expired'), 'silence');
  // The app was open while the time ran out.
  assert.equal(why('open', { expires_at: at(-0.1) }), 'silence');
  assert.equal(why('taken_back'), 'other');
});

test('a school that stopped looking stays while a request waits', () => {
  assert.deepEqual(withAsked([school({ id: 'fern' })], [request()], NOW).map(({ id }) => id), ['oak', 'fern']);
  assert.deepEqual(withAsked([school()], [request()], NOW).map(({ id }) => id), ['oak']);
  assert.deepEqual(withAsked([], [request({ status: 'declined' })], NOW), []);
  assert.equal(isWaiting(request({ expires_at: at(-1) }), NOW), false);
});

test('a week is right for 2 weeks', () => {
  assert.equal(weekIsFresh({ week_confirmed_at: at(-13) }, NOW), true);
  assert.equal(weekIsFresh({ week_confirmed_at: at(-14) }, NOW), false);
});

test('the calendar starts this week, or next week on a weekend', () => {
  const weeks = calendarWeeks(NOW);
  assert.equal(weeks.length, 6);
  assert.deepEqual(weeks[0].map(({ day, past }) => `${day} ${past}`), ['2027-01-11 true', '2027-01-12 false', '2027-01-13 false', '2027-01-14 false', '2027-01-15 false']);
  assert.deepEqual(weeks[5].map(({ day }) => day).slice(-1), ['2027-02-19']);
  assert.equal(calendarWeeks(new Date(2027, 0, 16, 9).getTime())[0][0].day, '2027-01-18');
  assert.equal(calendarWeeks(new Date(2027, 0, 17, 9).getTime())[0][0].day, '2027-01-18');
  // The clocks change on March 14, 2027 in most of the US.
  const spring = calendarWeeks(new Date(2027, 2, 8, 12).getTime()).flat();
  assert.equal(new Set(spring.map(({ day }) => day)).size, 30);
  assert.ok(spring.every(({ date }) => date.getDay() >= 1 && date.getDay() <= 5));
});

test('one day can differ from the usual week', () => {
  const [monday, tuesday] = [{ day: '2027-01-18', weekday: 'mon' as Day }, { day: '2027-01-19', weekday: 'tue' as Day }];
  const changes = [{ day: '2027-01-18', free: false }, { day: '2027-01-19', free: true }];
  assert.deepEqual([isFree(monday, week, []), isFree(tuesday, week, [])], [true, false]);
  assert.deepEqual([isFree(monday, week, changes), isFree(tuesday, week, changes)], [false, true]);
  // A Wednesday they never work is not a day off, and neither is one that is over.
  assert.deepEqual(daysOff(week, [...changes, { day: '2027-01-20', free: false }, { day: '2027-01-11', free: false }], '2027-01-12'), ['2027-01-18']);
});

test('days off in words', () => {
  const words = (...days: string[]) => daysOffWords(days, '2027-01-12');
  assert.equal(words(), null);
  assert.equal(words('2027-01-11'), null);
  assert.equal(words('2027-01-14', '2027-01-15'), 'Off Jan 14 and 15');
  assert.equal(words('2027-02-01', '2027-01-28', '2027-01-29'), 'Off Jan 28, 29 and Feb 1');
  assert.equal(words('2027-01-14', '2027-01-15', '2027-01-18', '2027-01-21', '2027-01-22'), 'Off Jan 14, 15, 18 and 2 more days');
});

test('a school hears about each request, until there are many', () => {
  const asked = (id: string) => request({ id, school: null, sub: { ...dana, id } });
  const [one] = requestNews([asked('a')], NOW);
  assert.deepEqual([one.title, one.line, one.href], ['Dana wants to join', 'For Thursdays and Fridays', '/find/sub/a']);
  assert.equal(requestNews(['a', 'b', 'c'].map(asked), NOW).length, 3);
  assert.deepEqual(requestNews(['a', 'b', 'c', 'd'].map(asked), NOW).map(({ title, href }) => [title, href]), [['4 subs want to join', '/bench/progress']]);
  assert.deepEqual(requestNews([request(), { ...asked('a'), expires_at: at(-1) }], NOW), []);
});

test('a yes to someone who asked is shown once, and only to them', () => {
  const yes = { id: 'm', status: 'talking', asked: true, unseen: true, answered_at: at(-1), days: ['thu'], sub: null, school: { name: 'Oak Street', person: 'Kim' } } as unknown as Match;
  assert.equal(yesIsNew(yes, [], NOW), true);
  assert.equal(yesIsNew(yes, [yesKey('m')], NOW), false);
  assert.equal(yesIsNew({ ...yes, asked: false }, [], NOW), false);
  assert.equal(yesIsNew({ ...yes, answered_at: at(-15) }, [], NOW), false);
  assert.equal(yesIsNew({ ...yes, school: null, sub: dana }, [], NOW), false);
  assert.deepEqual(matchNews([yes], [], NOW).map(({ title, href }) => [title, href]), [['Oak Street said yes!', '/chat/m/yes']]);
  assert.deepEqual(matchNews([yes], [yesKey('m')], NOW), []);
  // The bee landing with the news must not count as having seen the big moment.
  assert.equal(yesIsNew(yes, matchNews([yes], [], NOW).map(({ key }) => key), NOW), true);
  assert.equal(stepsOf(yes)[0], 'Request');
});

test('a sub on a break covers no day, and the gaps fill in the listing', () => {
  const on = (id: string, mornings: Day[], paused = false) => ({ check: { finished_on: '2026-12-01' }, bench: { paused_at: null }, sub: { id, mornings, afternoons: [], paused } }) as unknown as Match;
  assert.equal(standing(on('a', ['mon'], true), '2027-01-12'), 'away');
  assert.equal(standing(on('a', ['mon']), '2027-01-12'), 'ready');
  const views = (...weeks: Day[][]) => weeks.map((mornings) => ({ mornings, afternoons: [] }) as unknown as SubView);
  assert.deepEqual(daysToFill([]), ['mon', 'tue', 'wed', 'thu', 'fri']);
  assert.deepEqual(daysToFill(views(['mon', 'tue'], ['mon'])), ['wed', 'thu', 'fri']);
  assert.deepEqual(daysToFill(views(['mon', 'tue', 'wed', 'thu', 'fri'], ['mon'])), ['tue', 'wed', 'thu', 'fri']);
  const all: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
  assert.deepEqual(daysToFill(views(all, all)), []);
});

test('what a sub asked for fits on one line', () => {
  assert.equal(askedFor({ days: ['fri', 'thu'], rate: 25 }, 25), 'Wants to join Thu and Fri');
  assert.equal(askedFor({ days: ['mon', 'tue', 'wed', 'thu', 'fri'], rate: 25 }, 25), 'Wants to join any weekday');
  // They changed their rate after asking, so the page above says another number.
  assert.equal(askedFor({ days: ['thu'], rate: 25 }, 30), 'Wants to join Thu at $25');
  assert.equal(shortTimeLeft(request(), NOW), '6 days left');
  assert.equal(shortTimeLeft(request({ expires_at: at(0.5) }), NOW), 'Last day');
});

test('what is part of normal use has words and is not reported', () => {
  for (const hint of ['you_paused', 'school_gone', 'in_touch', 'asked_school', 'too_many_requests', 'school_changed', 'request_gone', 'sub_paused', 'day_closed']) {
    const error = { message: 'x', code: 'P0001', hint };
    assert.equal(isExpected(error), true, hint);
    assert.notEqual(explain(error), explain({ message: 'x', code: 'P0001' }), hint);
  }
});
