import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  atRiskWords, canAskRest, cancelledWords, closing, countSubs, daysPastCheck, daysToClose, goingWords, isShort, leavingWords, morePay, namesOf, offWords, pastWords, restWords, shortCents, shortPayOptions, type Cancel,
} from '@/lib/gone-wrong';
import { claimed, tapped, withTap, type Leaving, type Times } from '@/lib/on-shift';
import { askTimes, dayLine, needsSchool, needsTakeOver, subLine, type Ask, type SchoolDay, type SubDay } from '@/lib/shifts';

/** A time on Thursday, January 28, 2027, on a clock in Austin. */
const at = (time: string) => new Date(Date.parse(`2027-01-28T${time}:00Z`) + 6 * 60 * 60_000).toISOString();
const NOW = Date.parse(at('05:43'));
const TODAY = '2027-01-28';

const times = (more: Partial<Times> = {}): Times => ({
  due_at: at('08:00'), sure_at: null, on_way: null, on_way_at: null, in_at: null, in_by: null, out_at: null, fixed: false, went: null, note: null, told_late_at: null, state: 'open', said_in: null, said_out: null,
  said_words: null, said_at: null, sub_words: null, sub_said_at: null, final_in: null, final_out: null, agreed_by: null, ...more,
});
const day = (more: Partial<SchoolDay> = {}): SchoolDay => ({
  id: 'x', cover_id: 'c', day: TODAY, starts_at: at('08:00'), ends_at: at('15:00'), offset: -360, status: 'booked', teacher: { id: 't', name: 'Ms. Rivera', room: 'Maple Room' }, has_plan: true, cover_days: 1, split: false,
  match_id: 'ann', name: 'Ann Park', rate: 25, booked_at: null, asked_at: null, offer: null, plan_b: null, cancelled_at: null, nobody_at: null, quiet_until: null, line: [], times: times(), review: null, their_review: null,
  can_review: false, marks: [], ...more,
});
/** The same hours, some days later. */
const later = (days: number, more: Partial<SchoolDay> = {}) => {
  const move = (iso: string) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();
  return day({ id: `x${days}`, day: move(`${TODAY}T00:00:00Z`).slice(0, 10), starts_at: move(at('08:00')), ends_at: move(at('15:00')), ...more });
};
const subDay = (more: Partial<SubDay> = {}): SubDay => ({ ...day(), school: 'Little Oak', status: 'booked', rate: 25, arrive: null, ...more }) as SubDay;
const cancel = (more: Partial<Cancel> = {}): Cancel => ({ reason: 'plans', short: true, pay: 'none', cents: null, can_add: true, ...more });
const leaving = (more: Partial<Leaving> = {}): Leaving => ({ how: 'half_hour', said_at: at('10:00'), leave_by: at('10:30'), taken_at: null, ...more });

test('short notice is less than 24 hours, and every choice says what it comes to', () => {
  assert.equal(isShort(day(), NOW), true);
  assert.equal(isShort(day(), Date.parse(at('08:00')) - 86_400_000), false, 'exactly a day before is not short');
  assert.deepEqual(shortPayOptions([day()]).map(({ label }) => label), ['No', '2 hours, $50', 'All day, $175']);
  assert.deepEqual(shortPayOptions([day({ ends_at: at('10:00') })]).map(({ label }) => label), ['No', 'All day, $50'], 'two hours is the whole day');
  assert.equal(shortCents([day(), day({ rate: 20 })], 'hours'), 9000);
  assert.equal(shortCents([day()], 'none'), 0);
});

test('a school can add pay later, and never less', () => {
  assert.deepEqual(morePay(day({ cancel: cancel() })).map(({ value }) => value), ['hours', 'day']);
  assert.deepEqual(morePay(day({ cancel: cancel({ pay: 'hours' }) })).map(({ value }) => value), ['day']);
  assert.deepEqual(morePay(day({ cancel: cancel({ pay: 'day' }) })), []);
  assert.deepEqual(morePay(day({ cancel: cancel({ can_add: false }) })), []);
});

test('why a day is off, for both sides', () => {
  assert.equal(offWords({ school: 'Little Oak', cancel: cancel({ reason: 'closed' }) }), 'Little Oak is closed.');
  assert.equal(offWords({ school: 'Little Oak', cancel: null }), 'Little Oak does not need a sub.');
  assert.equal(cancelledWords(day({ cancel: cancel({ reason: 'teacher_back' }) }), 'today'), 'You cancelled today. The teacher is back. We told Ann, and it never counts against them.');
  assert.equal(cancelledWords(day({ name: null }), 'today'), 'You cancelled today.', 'nobody was booked');
});

test('closing: who hears it, who is let go, and who stays with the kids', () => {
  const here = day({ id: 'here', name: 'Cal Fox', match_id: 'cal', times: times({ in_at: at('05:30') }) });
  const days = [day(), later(1, { name: 'Bo Lee', match_id: 'bo' }), later(4), later(1, { id: 'a', status: 'asking', match_id: null, name: null, times: null }), here, later(1, { id: 'gone', status: 'cancelled' })];
  const what = closing(days, [TODAY, '2027-01-29'], NOW);
  assert.deepEqual(what.told.map(({ id }) => id), ['x', 'x1']);
  assert.deepEqual(what.short.map(({ id }) => id), ['x'], 'tomorrow morning is more than 24 hours away');
  assert.deepEqual(what.asked.map(({ id }) => id), ['a']);
  assert.deepEqual(what.here.map(({ id }) => id), ['here']);
  assert.equal(namesOf(what.told), 'Ann and Bo');
  assert.equal(countSubs([day(), later(4)]), 1, 'one person with two days');
  assert.ok(!closing([day({ ends_at: at('05:00') })], [TODAY], NOW).told.length, 'a day that is over stays as it is');
});

test('days to close: two weeks of school days, and any later one with something on it', () => {
  const list = daysToClose(TODAY, [later(20), later(22, { status: 'cancelled' })], []);
  assert.equal(list.length, 11);
  assert.equal(list.at(-1), later(20).day);
});

test('leaving: the kids come first, for the school', () => {
  const now = Date.parse(at('10:05'));
  const one = day({ times: times({ in_at: at('07:58'), leaving: leaving() }) });
  assert.equal(needsTakeOver(one, now), true);
  assert.equal(needsSchool(one, now), true);
  assert.equal(dayLine(one, now), 'Ann has to leave. Take over');
  assert.deepEqual(leavingWords(one, now), { title: 'Ann has to leave', line: 'Ann can stay until 10:30. Someone has to be with the kids.' });
  assert.match(leavingWords(one, Date.parse(at('10:31'))).line, /has to go now/);
  const left = day({ times: times({ in_at: at('07:58'), out_at: at('10:20'), leaving: leaving() }) });
  assert.equal(dayLine(left, Date.parse(at('10:21'))), 'Ann has left. Who is with the kids?');
  const safe = day({ times: times({ in_at: at('07:58'), leaving: leaving({ taken_at: at('10:06') }) }) });
  assert.equal(needsTakeOver(safe, now), false);
  assert.equal(leavingWords(safe, now).line, 'We told Ann they can go.');
  assert.equal(canAskRest(one, Date.parse(at('13:30'))), true);
  assert.equal(canAskRest(one, Date.parse(at('13:50'))), false);
  assert.equal(restWords(day({ name: 'Bo Lee', starts_at: at('10:45') })), 'Bo takes over at 10:45 AM.');
});

test('leaving: what the sub does, also when it is not sent', () => {
  const now = Date.parse(at('10:01'));
  const one = subDay({ times: times({ in_at: at('07:58'), leaving: leaving() }) });
  assert.equal(goingWords(one, false, now).title, 'Stay with the kids for now');
  assert.match(goingWords(one, true, Date.parse(at('10:00')) + 1000).line, /We are telling/, 'a second is not a problem yet');
  assert.equal(goingWords(one, true, now).title, 'Not sent yet. Call the school');
  assert.equal(goingWords(subDay({ times: times({ in_at: at('07:58'), leaving: leaving({ taken_at: at('10:01') }) }) }), false, now).title, 'You can go now');
  assert.equal(subLine(one, now), 'Stay with the kids for now');
});

test('leaving without a connection waits on the phone, and can be taken back there', () => {
  const said = withTap([], { shift: 'x', leave: { how: 'ten', at: at('10:00') } });
  const seen = tapped(subDay({ times: times({ in_at: at('07:58') }) }), said);
  assert.equal(seen.times!.leaving!.leave_by, at('10:10'));
  const changed = withTap(said, { shift: 'x', leave: { how: 'now', at: at('10:03') } });
  assert.equal(changed[0].leave!.how, 'now', 'the last word counts');
  assert.deepEqual(withTap(changed, { shift: 'x', leave: null }), []);
  const out = withTap(changed, { shift: 'x', out: { at: at('10:12'), came_in: null, went: 'good', note: '' } });
  assert.ok(out[0].leave && out[0].out, 'both are sent, in order');
});

test('someone who never clocked out ends when they left, not at the end of the day', () => {
  assert.equal(claimed(day({ times: times({ in_at: at('07:58'), leaving: leaving({ taken_at: at('10:20') }) }) })).to, at('10:20'));
});

test('a check that falls short of a booked day', () => {
  const risk = later(4, { check: { runs_out: '2027-01-30', renew_by: '2027-01-30', late: false } });
  assert.deepEqual(daysPastCheck([risk, day()], 'ann', '2026-01-30', NOW).map(({ id }) => id), ['x4']);
  assert.deepEqual(daysPastCheck([risk], 'ann', '2026-02-02', NOW), [], 'the last day still counts');
  assert.deepEqual(atRiskWords([risk], TODAY), { title: '1 booked day needs a new check', line: "Ann's check runs out before Mon, Feb 1. Renew it by Sat, Jan 30 to keep Ann, or we ask the next sub." });
  assert.equal(pastWords('Ann', 'Jan 30', [risk], TODAY), "Then Ann's check runs out after Jan 30, and Ann is booked Mon, Feb 1. Renew it by Sat, Jan 30, or we ask the next sub.");
  assert.match(pastWords('Ann', 'Jan 28', [day({ day: '2027-01-29' })], TODAY), /tomorrow\. We ask the next sub right away\.$/);
  assert.match(pastWords('Ann', 'Jan 28', [day({ day: '2027-01-29' }), risk], TODAY), /We ask the next sub for tomorrow right away\. Renew it by Sat, Jan 30 to keep Ann for the rest\.$/);
  assert.equal(needsSchool(risk, NOW), true);
  assert.equal(dayLine(risk, NOW), 'Ann needs a new check by Sat, Jan 30');
});

test('answered too late: three times, in order', () => {
  const ask = { why: 'covered', offset: -360, asked_at: at('05:41'), answer_by: at('05:51'), covered_at: at('05:54') } as Ask;
  assert.deepEqual(askTimes(ask, Date.parse(at('06:00'))).map(({ line }) => line), ['5:41 AM', '5:51 AM', '5:54 AM']);
  assert.equal(askTimes({ ...ask, covered_at: at('05:45') }, NOW).length, 2, 'their time was not over yet');
  assert.deepEqual(askTimes({ ...ask, why: 'cancelled' }, NOW), []);
});
