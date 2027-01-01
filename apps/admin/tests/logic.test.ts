import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activityLink, byDay, clockWords, howItWent, iconOf, readActivityQuery, SHOWS, type ActivityLine } from '../src/lib/activity-text.ts';
import { buildEmail } from '../src/lib/email-text.ts';
import { emailsOff } from '../src/lib/env.ts';
import { addressLines, clockAt, dueWords, howLong, isLate, momentAt } from '../src/lib/format.ts';
import { canBeWrong, factRows, starsAfter, type DayFacts } from '../src/lib/review-facts.ts';
import { CREDENTIAL_REASONS, draftMessage, missingChecks, missingSubChecks, REASONS, reasonOf, reasonsFor, reportDecisions, SUB_REASONS, VOUCHES } from '../src/lib/review.ts';

const papers = { proof_by_video: false, id_by_video: false };
const calls = { proof_by_video: true, id_by_video: true };

test('nothing can be approved until everything is ticked', () => {
  assert.equal(missingChecks(papers, []).length, 7);
  assert.deepEqual(missingChecks(papers, ['name', 'address', 'owner', 'date', 'id_name', 'id_face']).map((c) => c.id), ['id_date']);
  assert.equal(missingChecks(papers, ['tour', 'id_call']).length, 7, 'video ticks do not stand in for papers');
  assert.deepEqual(missingChecks(calls, ['tour', 'id_call']), []);
});

test('reasons fit how the school signed up', () => {
  assert.deepEqual(REASONS.filter((r) => r.when(calls)).map((r) => r.id), ['no_answer']);
  assert.ok(!REASONS.filter((r) => r.when(papers)).some((r) => r.id === 'no_answer'));
});

test('picked reasons become a message', () => {
  assert.equal(draftMessage('needs_more', []), '');
  assert.equal(draftMessage('needs_more', ['old']), 'Your paper is out of date. Send a newer one.');
  assert.equal(draftMessage('declined', ['address']), 'We could not approve your school. The address did not match your paper.');
  assert.ok(draftMessage('needs_more', REASONS.map((r) => r.id)).length <= 1000, 'all of them still fit');
});

test('a sub needs the safety checks as well as the ID', () => {
  assert.deepEqual(missingSubChecks({ id_by_video: false }, ['id_name', 'id_face', 'id_date']).map((c) => c.id), ['adult', 'offender']);
  assert.deepEqual(missingSubChecks({ id_by_video: true }, ['id_call']).map((c) => c.id), ['adult', 'offender'], 'a call does not stand in for them');
  assert.deepEqual(missingSubChecks({ id_by_video: false }, ['id_name', 'id_face', 'id_date', 'adult', 'offender']), []);
});

test('reasons fit how the sub signed up', () => {
  const byPhoto = reasonsFor('sub', { id_by_video: false }).map((r) => r.id);
  const byCall = reasonsFor('sub', { id_by_video: true }).map((r) => r.id);
  assert.ok(byPhoto.includes('id_blurry') && !byPhoto.includes('no_answer'));
  assert.ok(!byCall.includes('id_blurry') && byCall.includes('no_answer'));
  for (const always of ['under_18', 'offender', 'references']) assert.ok(byPhoto.includes(always) && byCall.includes(always));
  assert.ok(!byPhoto.includes('address'), 'subs have no school papers');
});

test('messages to subs talk about them, not a school', () => {
  assert.equal(draftMessage('needs_more', ['id_old'], 'sub'), 'Your ID has expired. Send one that is still valid.');
  assert.equal(draftMessage('declined', ['under_18'], 'sub'), 'We could not approve you. You have to be 18 or older to sub.');
  assert.match(draftMessage('declined', ['references'], 'sub', true), /^We took you off Subloom\. /);
  for (const decision of ['needs_more', 'declined'] as const) {
    const all = draftMessage(decision, SUB_REASONS.map((r) => r.id), 'sub');
    assert.ok(all.length <= 1000, 'all of them still fit');
    assert.ok(!/school/i.test(all));
  }
});

test('waiting times', () => {
  const now = Date.parse('2026-01-03T12:00:00Z');
  assert.equal(howLong('2026-01-03T11:59:50Z', now), '1 minute');
  assert.equal(howLong('2026-01-03T09:00:00Z', now), '3 hours');
  assert.equal(howLong('2026-01-02T11:00:00Z', now), '1 day');
  assert.equal(isLate('2026-01-02T13:00:00Z', now), false);
  assert.equal(isLate('2026-01-02T11:00:00Z', now), true);
});

test('addresses skip what is missing', () => {
  assert.deepEqual(addressLines({ street: '12 Oak St', street2: 'Suite 4', city: 'Austin', state: 'TX', zip: '78701' }), ['12 Oak St, Suite 4', 'Austin, TX 78701']);
  assert.deepEqual(addressLines({ street: '12 Oak St', street2: null, city: null, state: null, zip: null }), ['12 Oak St']);
});

test('emails cannot be broken by what someone typed', () => {
  const mail = buildEmail({
    side: 'school',
    decision: 'needs_more',
    school: 'Oak\r\nBcc: x@example.com <b>School</b>',
    to: '<img src=x> Kim',
    message: '<script>alert(1)</script> & "more"',
  });
  assert.ok(!/[\r\n]/.test(mail.subject));
  assert.ok(!/<script|<img|<b>/.test(mail.html));
  assert.ok(mail.text.includes('<script>'), 'plain text stays as typed');
});

test('a decline says it once', () => {
  const mail = buildEmail({ side: 'school', decision: 'declined', school: 'Oak', to: null, message: draftMessage('declined', ['old']) });
  assert.equal(mail.text.match(/could not approve/g)?.length, 1);
  assert.ok(mail.text.startsWith('Hi,'));
});

test('each answer to a sub has its own email', () => {
  const send = (decision: 'approved' | 'needs_more' | 'declined', message: string | null, wasApproved = false) =>
    buildEmail({ side: 'sub', decision, to: 'Sam Lee', message, wasApproved });
  assert.equal(send('approved', null).subject, 'You are in on Subloom');
  assert.ok(send('approved', null).text.startsWith('Hi Sam,'));
  assert.ok(send('needs_more', 'Send a new ID.').text.includes('Send a new ID.'));

  const no = send('declined', draftMessage('declined', ['under_18'], 'sub'));
  assert.equal(no.text.match(/could not approve/g)?.length, 1);
  const off = send('declined', draftMessage('declined', ['references'], 'sub', true), true);
  assert.equal(off.text.match(/took you off/g)?.length, 1);
  assert.ok(!off.text.includes('could not approve'));
});

test('real schools are never answered through the test inbox', () => {
  const off = (supabase: string, smtp: string) => {
    process.env.SUPABASE_URL = supabase;
    process.env.SMTP_HOST = smtp;
    return emailsOff();
  };
  assert.equal(off('https://abc.supabase.co', '127.0.0.1'), true);
  assert.equal(off('https://abc.supabase.co', 'localhost'), true);
  assert.equal(off('https://abc.supabase.co', ''), true);
  assert.equal(off('https://abc.supabase.co', 'smtp.example.com'), false);
  assert.equal(off('http://127.0.0.1:55321', '127.0.0.1'), false);
});

test('every way to answer about a sub has words, and only good news needs nothing done', () => {
  for (const outcome of ['vouched', 'doubts', 'unknown', 'concern']) assert.ok(VOUCHES[outcome].label);
  assert.deepEqual(Object.keys(VOUCHES).filter((outcome) => !VOUCHES[outcome].next), ['vouched']);
});

test('a credential we could not confirm says what to do', () => {
  for (const reason of CREDENTIAL_REASONS) assert.ok(reason.fix.length <= 1000 && /[.]$/.test(reason.fix));
});

test('a time is read on the clock of the school, also when that clock changes', () => {
  assert.equal(momentAt('2027-01-28', '07:45', 'America/Chicago'), '2027-01-28T13:45:00.000Z');
  assert.equal(momentAt('2027-07-01', '07:45', 'America/Chicago'), '2027-07-01T12:45:00.000Z');
  assert.equal(momentAt('2027-03-14', '08:00', 'America/New_York'), '2027-03-14T12:00:00.000Z', 'the morning the clock moves');
  assert.equal(momentAt('2027-01-28', '7:45', 'America/Chicago'), null);
  assert.equal(momentAt('2027-01-28', '24:10', 'America/Chicago'), null);
  assert.equal(clockAt('2027-01-28T13:45:00.000Z', 'America/Chicago'), '07:45');
});

const everything = { show: 'all', side: null, search: '', about: null, page: 1 } as const;

test('the list of activity reads its address, also an odd one', () => {
  assert.deepEqual(readActivityQuery({}), everything);
  assert.deepEqual(readActivityQuery({ show: 'nope', side: ['x'], q: '  ', about: "1'; drop", page: '-3' }), everything);
  const id = '00000000-0000-4000-8000-000000000001';
  assert.deepEqual(readActivityQuery({ show: 'failed', side: 'sub', q: ' Sam ', about: id, page: '2.9' }), { show: 'failed', side: 'sub', search: 'Sam', about: id, page: 2 });
  assert.equal(readActivityQuery({ page: '1e99' }).page, 100_000);
});

test('a filter keeps the others and starts on the first page', () => {
  const query = { ...everything, search: 'Sam & Co', page: 4 };
  assert.equal(activityLink(query, { show: 'got' }), '/activity?show=got&q=Sam+%26+Co');
  assert.equal(activityLink(query, { page: 5 }), '/activity?q=Sam+%26+Co&page=5');
  assert.equal(activityLink(query, { search: '' }), '/activity');
  for (const { value } of SHOWS) assert.equal(readActivityQuery(Object.fromEntries(new URL(activityLink(query, { show: value }), 'http://x').searchParams)).show, value);
});

test('it says how an alert went, and never that someone saw it', () => {
  assert.equal(howItWent({ state: null, how: null }), null);
  assert.deepEqual(
    [howItWent({ state: 'sent', how: 'push' }), howItWent({ state: 'sent', how: 'email' }), howItWent({ state: 'sent', how: null }), howItWent({ state: 'waiting', how: null }), howItWent({ state: 'failed', how: null })].map((one) => one?.label),
    ['Push', 'Email', 'Sent', 'Waiting', 'Did not go out']
  );
  assert.equal(iconOf({ what: 'got', how: 'email', kind: 'ask' }), 'mail');
  assert.equal(iconOf({ what: 'got', how: null, kind: 'ask' }), 'bell');
  assert.equal(iconOf({ what: 'did', how: null, kind: 'something new' }), 'dots');
});

test('lines go under their day in Central time, also around midnight and when the clock changes', () => {
  const on = (at: string) => ({ at }) as ActivityLine;
  // 12:30 AM on January 6 in Austin.
  const now = Date.parse('2027-01-06T06:30:00Z');
  const days = byDay([on('2027-01-06T06:10:00Z'), on('2027-01-06T05:50:00Z'), on('2027-01-05T07:00:00Z'), on('2027-01-04T20:00:00Z')], now);
  assert.deepEqual(days.map((day) => [day.title, day.lines.length]), [['Today', 1], ['Yesterday', 2], ['Monday, January 4', 1]]);
  assert.equal(clockWords('2027-01-06T06:10:00Z').replace(/\s/g, ' '), '12:10 AM');
  assert.equal(byDay([on('2027-03-13T12:00:00Z')], Date.parse('2027-03-14T23:00:00Z'))[0].title, 'Yesterday');
  assert.equal(byDay([on('2026-12-31T18:00:00Z')], Date.parse('2027-01-01T18:00:00Z'))[0].title, 'Yesterday');
  assert.deepEqual(byDay([]), []);
});

test('a promise says how long is left, and turns urgent before it runs out', () => {
  const now = Date.parse('2027-03-01T12:00:00Z');
  assert.deepEqual(dueWords({ what: 'Decide', by: '2027-03-03T13:00:00Z' }, now), { label: 'Decide within 2 days', tone: 'wait', soon: false });
  assert.deepEqual(dueWords({ what: 'Read', by: '2027-03-01T17:30:00Z' }, now), { label: 'Read within 5 hours', tone: 'fix', soon: true });
  assert.deepEqual(dueWords({ what: 'Read', by: '2027-03-01T09:00:00Z' }, now), { label: 'Read now · 3 hours late', tone: 'fix', soon: true });
});

test('only what can happen is offered for a report', () => {
  const values = (state: { paused: boolean; approved: boolean }) => reportDecisions('Sam', state).map((one) => one.value);
  assert.deepEqual(values({ paused: false, approved: true }), ['none', 'keep', 'off']);
  assert.deepEqual(values({ paused: true, approved: true }), ['back', 'keep', 'off']);
  assert.deepEqual(values({ paused: false, approved: false }), ['none']);
  // Whoever it is about never reads that there was a report, or who sent it.
  for (const one of reportDecisions('Sam', { paused: true, approved: true })) assert.doesNotMatch(one.toOther, /report|Sam|day/i);
  for (const reason of ['child', 'person', 'place', 'harass', 'unsafe']) assert.equal(reasonOf(reason).urgent, true);
});

test('an approved school can be taken off, and hears it in the right words', () => {
  assert.ok(reasonsFor('school', {}, true).some((reason) => reason.id === 'safety'));
  assert.ok(!reasonsFor('school', {}).some((reason) => reason.id === 'safety'));
  const message = draftMessage('declined', ['safety'], 'school', true);
  assert.match(message, /^We took you off Subloom\. /);
  const { subject, text } = buildEmail({ side: 'school', school: 'Oak House', decision: 'declined', to: 'Kim A', message, wasApproved: true });
  assert.equal(subject, 'Oak House on Subloom');
  assert.equal(text.match(/off Subloom/g)?.length, 1);
});

/** A day in Austin that began at 8:00. They clocked in at 7:56 and out at 3:04. */
const dayFacts = (more: Partial<DayFacts> = {}): DayFacts => ({
  zone: 'America/Chicago', starts_at: '2027-01-28T14:00:00Z', ends_at: '2027-01-28T21:00:00Z', booked_at: '2027-01-26T14:00:00Z', has_plan: true, plan_changed_at: null, plan_opened_at: '2027-01-28T02:10:00Z', leaving: null,
  due_at: '2027-01-28T14:00:00Z', on_way: null, on_way_at: null, in_at: '2027-01-28T13:56:00Z', in_by: 'sub', out_at: '2027-01-28T21:04:00Z', fixed: false, state: 'agreed', said_in: null, said_out: null, final_in: null, final_out: null, agreed_by: null, ...more,
});

test('what the clock can and can not prove about a review', () => {
  const shows = (tag: 'late' | 'left_early' | 'no_plan', more: Partial<DayFacts> = {}) => factRows([tag], 2, dayFacts(more))[0].shows;
  assert.equal(shows('late'), 'wrong');
  assert.equal(shows('late', { in_at: '2027-01-28T14:09:00Z' }), 'right');
  assert.equal(shows('late', { in_at: '2027-01-28T14:09:00Z', due_at: '2027-01-28T14:10:00Z' }), 'wrong', 'they said so before, and the school knew');
  assert.equal(shows('late', { in_by: 'school' }), 'open', 'someone typed that time in');
  assert.equal(shows('late', { fixed: true }), 'open');
  assert.equal(shows('late', { in_at: null }), 'open');
  assert.equal(shows('left_early'), 'wrong');
  assert.equal(shows('left_early', { final_out: '2027-01-28T20:00:00Z' }), 'right', 'what both agreed on goes first');
  assert.equal(shows('left_early', { out_at: null }), 'open');
  assert.equal(shows('no_plan'), 'open', 'opened is not the same as followed');
});

test('an opinion is never a fact to take a review off for', () => {
  assert.deepEqual(canBeWrong(['late', 'hard_time']), ['late', 'mixed_up', 'other']);
  assert.deepEqual(canBeWrong([]), ['mixed_up', 'other']);
  const last = factRows(['hard_time'], 1, dayFacts()).at(-1)!;
  assert.equal(last.says, 'Hard time with kids, 1 star');
  assert.match(last.proof, /opinion/);
});

test('what taking a review off does to the stars', () => {
  assert.equal(starsAfter({ count: 5, stars: 4.2, count_without: 4, stars_without: 4.8 }), 'Their stars go from 4.2 to 4.8, everywhere at once.');
  assert.match(starsAfter({ count: 3, stars: 3.7, count_without: 2, stars_without: 4.5 }), /^Only 2 reviews would be left/);
  assert.match(starsAfter({ count: 1, stars: 1, count_without: 0, stars_without: null }), /no stars yet/);
});
