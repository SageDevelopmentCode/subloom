import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  allPaid, byPerson, centsOf, isIn, notFinalLine, openProblem, overOf, owedLine, owedOf, owing, paidIn, paidLine, paidList, payDates, payList, payToDo, peopleWords, periodWords, sumOwed, sumPaid, toConfirm, whichDays,
  workedWords, type DayPay, type Pay, type Payment, type PayProblem,
} from '@/lib/pay';
import { moneyWords, payCents } from '@/lib/rate';
import { payNews } from '@/lib/shift-news';

const day = (more: Partial<DayPay> = {}): DayPay => ({
  id: 'd1', why: 'worked', shift_id: 's1', match_id: 'm1', name: 'Sam Rivera', who: 'sam', gone: false, day: '2027-01-28', came_in: '2027-01-28T13:56:00Z', went_out: '2027-01-28T21:04:00Z',
  starts_at: '2027-01-28T14:00:00Z', ends_at: '2027-01-28T21:00:00Z', offset: -360, rate: 25, cents: 17833, paid_cents: 0, owed_at: '2027-01-28T22:00:00Z', checking: false, can_say_not_paid: false, payments: [], problem: null, ...more,
});
const payment = (more: Partial<Payment> = {}): Payment => ({
  id: 'p1', batch: 'b1', cents: 17833, said_cents: 17833, how: 'cash', paid_on: '2027-01-29', marked_at: '2027-01-29T15:00:00Z', status: 'marked', answered_at: null, close_at: '2027-02-05T15:00:00Z', wait_until: null, ...more,
});
const problem = (more: Partial<PayProblem> = {}): PayProblem => ({
  id: 'x', kind: 'not_paid', words: null, got_cents: null, real_in: null, real_out: null, made_at: '2027-01-30T15:00:00Z', payment_id: 'p1', school_answer: null, school_words: null, school_at: null, ended_at: null, ended_by: null, settled: null, ...more,
});
const pay = (days: DayPay[]): Pay => ({ now: '', today: '2027-01-29', year: 2027, days, waiting: [] });
const NOW = Date.parse('2027-01-29T16:00:00Z');

test('pay is by the minute, and the same as in the database', () => {
  assert.equal(payCents(25, 428), 17833);
  assert.equal(payCents(25, 420), 17500);
  assert.equal(payCents(25, 364), 15167);
  assert.equal(moneyWords(17833), '$178.33');
  assert.equal(moneyWords(17500), '$175');
  assert.equal(moneyWords(17805), '$178.05');
  assert.equal(moneyWords(159003), '$1,590.03');
  assert.equal(moneyWords(0), '$0');
  assert.equal(workedWords(day()), '7 h 8 min at $25');
});

test('what is owed', () => {
  assert.equal(owedOf(day()), 17833);
  assert.equal(owedOf(day({ checking: true })), 0, 'not while the hours are open');
  assert.equal(owedOf(day({ paid_cents: 15000 })), 2833, 'the rest');
  assert.equal(owedOf(day({ paid_cents: 20000 })), 0);
  assert.equal(overOf(day({ paid_cents: 20000 })), 2167, 'and never less than nothing');
  assert.equal(owedLine([day()]), 'Thu, Jan 28 · 7 h 8 min at $25');
  assert.equal(owedLine([day({ paid_cents: 15000 })]), 'Thu, Jan 28 · the rest of $178.33');
  assert.equal(owedLine([day(), day({ id: 'd2', day: '2027-01-29' })]), 'Jan 28 and 29');
  assert.equal(whichDays(['25', '26', '27', '28'].map((n) => ({ day: `2027-01-${n}` }))), '4 days');
});

test('one row for each person, whoever waited longest first', () => {
  const people = byPerson([day({ id: 'a', who: 'ann', name: 'Ann Ruiz', day: '2027-01-28', cents: 100 }), day({ id: 'b', day: '2027-01-29' }), day({ id: 'c', day: '2027-01-27' })]);
  assert.deepEqual(people.map(({ who, cents }) => [who, cents]), [['sam', 35666], ['ann', 100]]);
  assert.equal(sumOwed(people.flatMap(({ days }) => days)), 35766);
  assert.equal(peopleWords(people), 'Sam and Ann');
  assert.equal(peopleWords([{ name: 'Sam Lee' }, { name: 'Sam Ortiz' }]), '2 subs', 'two people with one name');
  assert.equal(peopleWords([{ name: 'Sam Lee' }]), 'Sam');
});

test('a payment for several days is one line, and one that did not arrive is none', () => {
  const paid = paidList([
    day({ payments: [payment()] }),
    day({ id: 'd2', day: '2027-01-29', payments: [payment({ id: 'p2', status: 'got' })] }),
    day({ id: 'd3', who: 'ann', name: 'Ann Ruiz', payments: [payment({ id: 'p3', status: 'got' })] }),
    day({ id: 'd4', payments: [payment({ id: 'p4', batch: 'b2', status: 'missing' })] }),
  ]);
  assert.deepEqual(paid.map(({ name, cents, status }) => [name, cents, status]), [['Ann Ruiz', 17833, 'got'], ['Sam Rivera', 35666, 'marked']]);
  assert.equal(paidLine(paid[1], true), 'Waiting for Sam');
  assert.equal(paidLine(paid[1], false), 'Did you get it?');
  assert.equal(paidLine(paid[0], true), 'Ann got it');
  assert.equal(paidLine({ ...paid[0], status: 'closed' }, true), 'Marked paid', 'never that they got it');
  assert.equal(paidLine({ ...paid[0], cents: 15000 }, true), 'Ann got part of it');
});

test('totals go by the date it was paid', () => {
  assert.ok(isIn('week', '2027-01-25', '2027-01-31'), 'Monday to Sunday');
  assert.ok(!isIn('week', '2027-01-24', '2027-01-25'));
  assert.ok(isIn('week', '2026-12-31', '2027-01-01'), 'also over New Year');
  assert.ok(!isIn('year', '2026-12-31', '2027-01-01'));
  const paid = paidList([day({ payments: [payment({ paid_on: '2027-01-29' })] }), day({ id: 'd2', payments: [payment({ batch: 'b2', paid_on: '2027-01-11' })] })]);
  assert.equal(sumPaid(paidIn(paid, 'week', '2027-01-29')), 17833);
  assert.equal(sumPaid(paidIn(paid, 'month', '2027-01-29')), 35666);
  assert.equal(sumPaid(paidIn(paid, 'month', '2027-02-01')), 0);
  assert.deepEqual([periodWords('week', '2027-01-29'), periodWords('month', '2027-01-29'), periodWords('year', '2027-01-29')], ['This week', 'January', '2027']);
});

test('what needs someone', () => {
  assert.equal(payToDo(pay([day(), day({ id: 'd2' })]), true, NOW), 1, 'one sub to pay');
  assert.equal(payToDo(pay([day()]), false, NOW), 0, 'nothing for the sub to do');
  const marked = day({ paid_cents: 17833, payments: [payment()] });
  assert.equal(payToDo(pay([marked]), true, NOW), 0);
  assert.equal(payToDo(pay([marked]), false, NOW), 1);
  const waits = day({ paid_cents: 17833, payments: [payment({ wait_until: '2027-02-01T15:00:00Z' })] });
  assert.equal(toConfirm([waits], NOW).length, 0, 'they said they would wait');
  assert.equal(toConfirm([waits], Date.parse('2027-02-01T15:00:01Z')).length, 1);
  const asked = day({ payments: [payment({ status: 'missing' })], problem: problem() });
  assert.equal(payToDo(pay([asked]), true, NOW), 1, 'one question, not also a day to pay');
  assert.equal(payToDo(pay([day({ ...asked, problem: problem({ school_answer: 'reply' }) })]), false, NOW), 1);
});

test('all paid up only when nothing is open', () => {
  const done = day({ paid_cents: 17833, payments: [payment()] });
  assert.ok(allPaid(pay([done])));
  assert.ok(!allPaid(pay([done, day({ id: 'd2' })])));
  assert.ok(!allPaid(pay([done, day({ id: 'd2', checking: true })])));
  assert.ok(!allPaid(pay([day({ ...done, problem: problem() })])), 'not with a problem');
  assert.ok(allPaid(pay([day({ ...done, problem: problem({ ended_at: '2027-01-30T15:00:00Z' }) })])));
  assert.equal(openProblem(day({ problem: problem({ ended_at: '2027-01-30T15:00:00Z' }) })), null);
  assert.equal(owing([done]).length, 0);
});

test('what is missing before a day is final', () => {
  const one = { id: 's', day: '2027-01-28', name: 'Sam Rivera', match_id: null, can_open: true };
  assert.equal(notFinalLine({ ...one, state: 'open' }, true), 'Check the hours');
  assert.equal(notFinalLine({ ...one, state: 'open' }, false), 'The school checks the hours');
  assert.equal(notFinalLine({ ...one, state: 'changed' }, true), 'Sam is checking the hours');
  assert.equal(notFinalLine({ ...one, state: 'disputed' }, false), 'Our team is looking at the hours');
  assert.equal(notFinalLine({ ...one, state: 'unknown' }, false), 'Add your hours');
});

test('amounts and dates to fill in', () => {
  assert.equal(centsOf('150'), 15000);
  assert.equal(centsOf('$1,150.5'), 115050);
  assert.equal(centsOf('178.33'), 17833);
  for (const wrong of ['', 'ten', '1.234', '-5', '1e3']) assert.equal(centsOf(wrong), null, wrong);
  assert.deepEqual(payDates([day({ day: '2027-01-27' }), day()], '2027-01-29'), ['2027-01-29', '2027-01-28']);
  assert.equal(payDates([day({ day: '2026-01-01' })], '2027-01-29').length, 60);
  // Cancelled the evening before, and paid the same evening.
  assert.deepEqual(payDates([day({ why: 'short_notice', day: '2027-01-29', owed_at: '2027-01-28T23:00:00Z' })], '2027-01-28'), ['2027-01-28']);
});

test('pay for short notice says so, and is never mistaken for hours worked', () => {
  const short = day({ why: 'short_notice', went_out: '2027-01-28T15:56:00Z', cents: 5000 });
  assert.equal(workedWords(short), 'Short notice, 2 h at $25');
  assert.equal(owedLine([short]), 'Thu, Jan 28 · Short notice, 2 h at $25');
});

test('the pay list opens in a spreadsheet, and a name never runs in it', () => {
  const days = [day({ name: '=HYPERLINK("x")', payments: [payment({ status: 'got' })] }), day({ id: 'd2', name: 'Oak, Inc', payments: [payment({ paid_on: '2026-12-31' }), payment({ id: 'p3', status: 'missing' })] })];
  const lines = payList(days, true, 2027).split('\r\n');
  assert.equal(lines.length, 3, 'only this year, and only what was paid');
  assert.equal(lines[1], `"'=HYPERLINK(""x"")",2027-01-28,7.13,25,178.33,2027-01-29,Cash,Yes`);
  assert.equal(lines[2], 'Total,,,,178.33,,,');
});

test('the first tab says what pay needs, and nothing when it needs nothing', () => {
  const owed = [day(), day({ id: 'd2', day: '2027-01-29' })];
  assert.deepEqual(payNews(pay(owed), true, NOW).map(({ title, line, href }) => [title, line, href]), [['Pay Sam $356.66', 'Jan 28 and 29', '/pay/mark?who=sam']]);
  assert.deepEqual(payNews(pay(owed), false, NOW), [], 'the sub only waits');
  const two = payNews(pay([day(), day({ id: 'd3', who: 'ann', name: 'Ann Ruiz' })]), true, NOW);
  assert.deepEqual(two.map(({ title, href }) => [title, href]), [['Pay 2 subs $356.66', '/pay/mark']]);
  const marked = pay([day({ paid_cents: 17833, payments: [payment()] })]);
  assert.deepEqual(payNews(marked, true, NOW), []);
  assert.deepEqual(payNews(marked, false, NOW).map(({ title, href }) => [title, href]), [['Did you get paid?', '/pay/got/b1']]);
  const asked = pay([day({ payments: [payment({ status: 'missing' })], problem: problem() })]);
  assert.deepEqual(payNews(asked, true, NOW).map(({ title, href }) => [title, href]), [['Sam did not get it yet', '/pay/problem/d1']], 'one line, not also one to pay');
  assert.deepEqual(payNews(null, true, NOW), []);
});
