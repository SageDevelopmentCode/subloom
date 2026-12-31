import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account } from '@/lib/account';
import { standing } from '@/lib/bench';
import { landing } from '@/lib/next-route';
import { backIsNew, backKey, beforeSending, endOfPhone, isLate, lostWords, mayOpen, openReport, otherSide, pauseOf, pauseSteps, pauseWords, photoTips, reportLine, reportSteps, wasTakenOff, type Report, type TeamPause } from '@/lib/safety';
import { dayNews } from '@/lib/shift-news';
import { dayLine, inGroups, mustTakeOver, needsSchool, type SchoolDay, type SubDay } from '@/lib/shifts';

const NOW = Date.parse('2027-01-28T18:00:00Z');
const at = (hours: number) => new Date(NOW + hours * 60 * 60 * 1000).toISOString();
const ID = '11111111-1111-4111-8111-111111111111';

const report = (more: Partial<Report> = {}): Report => ({
  id: ID, match_id: 'm', shift_id: null, reason: 'person', danger: false, made_at: at(-1), read_by: at(23), read_at: null, decide_by: at(71), told_at: null, answer: null, pauses: false, added: 0, name: 'Ann', owes: false, ...more,
});
const pause = (more: Partial<TeamPause> = {}): TeamPause => ({
  id: ID, at: at(-1), decide_by: at(71), told: true, question: null, asked_at: null, words: null, said_at: null, call_at: null, ended_at: null, ended_as: null, answer: null, off: 2, ...more,
});
const account = (role: 'school' | 'sub', status: string, held: TeamPause | null = null) =>
  ({ profile: { id: 'p', role }, school: role === 'school' ? { status } : null, sub: role === 'sub' ? { status } : null, pause: held, documents: [], references: [] }) as unknown as Account;
const day = (more: Partial<SchoolDay> = {}): SchoolDay => ({
  id: 'x', cover_id: 'c', day: '2027-01-28', starts_at: at(-4), ends_at: at(3), offset: -360, status: 'booked',
  teacher: { id: 't', name: 'Ms. Rivera', room: 'Maple Room' }, has_plan: true, cover_days: 1, split: false, match_id: 'm', name: 'Ann Lee', rate: 25, booked_at: at(-50), asked_at: null, offer: null,
  plan_b: null, cancelled_at: null, nobody_at: null, quiet_until: null, line: [], review: null, their_review: null, can_review: false, marks: [],
  times: { due_at: at(-4), in_at: at(-4), out_at: null, state: 'open' } as SchoolDay['times'], ...more,
});
const lost = { name: 'Ann', match_id: 'm', how: 'off' as const, at: at(-1), paused: true, back: false };

test('a report says what happens next, who does it and by when', () => {
  const [told, read, decided] = reportSteps(report(), NOW);
  assert.deepEqual([told.state, read.state, decided.state], ['done', 'now', 'later']);
  assert.match(read.line, /^By tomorrow at /);
  assert.deepEqual(reportSteps(report({ read_at: at(-0.5) }), NOW).map(({ state }) => state), ['done', 'done', 'now']);
  assert.deepEqual(reportSteps(report({ told_at: at(0) }), NOW).map(({ state }) => state), ['done', 'done', 'done']);
});

test('it says so when our team is late, and only then', () => {
  assert.equal(isLate(report(), NOW), false);
  assert.equal(isLate(report({ read_by: at(-1) }), NOW), true);
  assert.equal(isLate(report({ read_by: at(-1), read_at: at(-2) }), NOW), false);
  assert.equal(isLate(report({ decide_by: at(-1), read_at: at(-2) }), NOW), true);
  assert.equal(isLate(report({ decide_by: at(-1), told_at: at(-2) }), NOW), false);
  assert.match(reportSteps(report({ read_by: at(-1) }), NOW)[1].line, /Later than we said/);
  assert.match(reportLine(report({ read_by: at(-1) }), NOW), /Later than we said/);
  assert.match(pauseSteps(pause({ decide_by: at(-1) }), NOW)[2].line, /Later than we said/);
});

test('the reporter sees what is true about the other side', () => {
  assert.equal(otherSide(report({ pauses: true })).title, 'Ann is paused for now');
  assert.equal(otherSide(report()).title, 'Nothing changes for Ann yet');
  assert.equal(otherSide(report({ told_at: at(0) })).title, 'Ann does not hear it was you');
});

test('only real danger after a day together says that it may pause someone', () => {
  const said = (more: object) => beforeSending({ reason: 'person', danger: false, name: 'Ann', met: true, ...more }).line;
  assert.equal(said({ reason: 'child' }), 'We may pause Ann right away');
  assert.equal(said({ danger: true }), 'We may pause Ann right away');
  assert.equal(said({}), 'Ann keeps going for now');
  assert.equal(said({ reason: 'child', met: false }), 'Ann keeps going for now');
});

test('an open report is found by its chat', () => {
  assert.equal(openReport([report({ told_at: at(0) })], 'm'), undefined);
  assert.equal(openReport([report()], 'm')?.id, ID);
});

test('someone who is paused never reads who told us, or about which day', () => {
  for (const school of [true, false]) {
    const { title, line } = pauseWords(pause(), school);
    assert.doesNotMatch(`${title} ${line}`, /today|yesterday|\d|child|sub told|school told/i);
  }
  assert.match(pauseWords(pause({ told: false, question: 'x' }), false).line, /question/);
});

test('a pause moves people, and what they are owed stays open', () => {
  const paused = account('sub', 'approved', pause());
  assert.deepEqual(landing(paused), ['/paused']);
  for (const path of ['/paused', '/paused/side', '/pay', '/pay/got/1', '/settings', '/settings/delete', '/reported', `/reported/${ID}`, `/day/${ID}`, `/day/${ID}/clock-out`, `/day/mark/${ID}`, `/chat/${ID}/report`]) assert.equal(mayOpen(paused, path), true, path);
  for (const path of ['/home', '/days', '/find', '/schools', '/chat', `/chat/${ID}`, '/day/out', '/day/teachers', `/day/ask/${ID}`, '/profile/free', '/bench/order']) assert.equal(mayOpen(paused, path), false, path);
});

test('someone who was taken off keeps their pay and the way out', () => {
  const off = account('school', 'declined');
  assert.deepEqual(landing(off), ['/school/checklist']);
  for (const path of ['/pay', '/settings/delete', `/day/${ID}`, '/school/checklist', '/school/ask/look_again', '/start']) assert.equal(mayOpen(off, path), true, path);
  for (const path of ['/home', '/find', '/paused', `/reported/${ID}`]) assert.equal(mayOpen(off, path), false, path);
});

test('everything is open to everyone else, and the pause pages are not', () => {
  const fine = account('sub', 'approved');
  assert.deepEqual(landing(fine), ['/home']);
  for (const path of ['/home', '/chat', '/paused/back']) assert.equal(mayOpen(fine, path), true, path);
  for (const path of ['/paused', '/paused/side']) assert.equal(mayOpen(fine, path), false, path);
});

test('welcome back plays once, and only after a pause that ended well', () => {
  const back = { pause: pause({ ended_at: at(0), ended_as: 'back' }) };
  assert.equal(pauseOf(back), null);
  assert.equal(backIsNew(back, []), true);
  assert.equal(backIsNew(back, [backKey(back.pause)]), false);
  assert.equal(backIsNew({ pause: pause({ ended_at: at(0), ended_as: 'off' }) }, []), false);
  assert.equal(backIsNew({ pause: null }, []), false);
});

test('a school hears that a sub is lost, and never why', () => {
  assert.deepEqual(lostWords(lost, null), { title: 'Ann cannot come', line: 'Ann is paused on Subloom for now.' });
  assert.equal(lostWords({ ...lost, paused: false }, null).line, 'Ann is not on Subloom right now.');
  assert.match(lostWords({ ...lost, how: 'stop' }, day({ status: 'asking' })).line, /We are asking your bench/);
  assert.match(lostWords({ ...lost, how: 'stop' }, day({ status: 'nobody' })).line, /Nobody on your bench/);
  assert.match(lostWords({ ...lost, how: 'stop' }, day({ status: 'booked', name: 'Ruth Bennett' })).title, /^Ruth takes over at /);
  assert.doesNotMatch(lostWords({ ...lost, how: 'stop' }, null).line, /We are asking your bench/);
});

test('a sub who has to stop needs the school right now', () => {
  const stops = day({ lost: { ...lost, how: 'stop' } });
  assert.equal(mustTakeOver(stops, NOW), true);
  assert.equal(needsSchool(stops, NOW), true);
  assert.equal(dayLine(stops, NOW), 'Ann has to stop. Take over now');
  assert.equal(needsSchool(day(), NOW), false);
  assert.equal(mustTakeOver(day({ lost: { ...lost, how: 'stop', back: true } }), NOW), false);
});

test('a day that went off with the school can be asked for again', () => {
  const off = day({ status: 'cancelled', off_by_team: true, starts_at: at(20), ends_at: at(27), times: null });
  assert.equal(dayLine(off, NOW), 'Went off. Ask again?');
  assert.equal(inGroups([off], NOW).ready.length, 1);
  assert.equal(inGroups([{ ...off, off_by_team: false }], NOW).over.length, 1);
});

test('the first tab says it on both sides', () => {
  const asking = day({ status: 'asking', starts_at: at(20), ends_at: at(27), day: '2027-01-29', times: null, name: null, match_id: null, lost });
  const [news] = dayNews({ schoolDays: [asking], asks: null, subDays: null, marks: [] }, [], NOW);
  assert.equal(news.title, 'Ann cannot come tomorrow');
  assert.deepEqual(dayNews({ schoolDays: [{ ...asking, lost: { ...lost, back: true } }], asks: null, subDays: null, marks: [] }, [], NOW), []);
  const off = { id: 'y', day: '2027-01-29', starts_at: at(20), ends_at: at(27), offset: -360, status: 'cancelled', school: 'Little Oak', school_paused: true, times: null } as unknown as SubDay;
  assert.equal(dayNews({ schoolDays: null, asks: null, subDays: [off], marks: [] }, [], NOW)[0].title, 'Your shift tomorrow is off');
});

test('our pause is not the pause of a school, or a break', () => {
  const match = { check: { finished_on: '2026-12-01' }, sub: null, bench: { paused_at: at(-1), note: null, order: {} } } as unknown as Parameters<typeof standing>[0];
  assert.equal(standing(match, '2027-01-28'), 'paused');
  assert.equal(standing({ ...match, unavailable: true }, '2027-01-28'), 'unavailable');
});

test('small helpers', () => {
  assert.equal(endOfPhone('+1 (512) 555-0142'), '0142');
  assert.equal(endOfPhone(null), null);
  assert.equal(photoTips('Take a new selfie.')[0], 'Face a window, with no hat or glasses');
  assert.equal(photoTips('We could not read your paper.')[0], 'Use bright light, away from shadows');
  assert.deepEqual(photoTips('Your reference did not answer.'), []);
  assert.equal(wasTakenOff('We took you off Subloom. Because.'), true);
  assert.equal(wasTakenOff('We could not approve you.'), false);
});
