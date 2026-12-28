import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerForCheck, hasSsn, join, lastWords, linesOf, type Message } from '@/lib/chat';
import { addressOf, hasChat, isYourTurn, type Match, type Meeting } from '@/lib/match';
import { benchKey, benchMoment, matchNews } from '@/lib/match-moments';
import { newId } from '@/lib/new-id';
import type { SubView } from '@/lib/school-view';
import { buttonOf, canJoin, checkVideoLink, nextOf, stepsDone, videoLink } from '@/lib/steps';
import { checkFinished, dateOf, dateWords, daysAhead, formatDate, slotsOf, whenWords } from '@/lib/when';

/** A Tuesday at noon, on this computer's clock. */
const NOW = new Date(2027, 0, 12, 12, 0).getTime();
const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

const sub = { id: 's', name: 'Sam L.', rate: 25, mornings: ['thu'], afternoons: [] } as unknown as SubView;
const school = { name: 'Oak School', person: 'Kim', city: 'Austin' } as NonNullable<Match['school']>;
const talking = (change: Partial<Match> = {}): Match =>
  ({ id: 'm', status: 'talking', days: ['thu'], sub, school: null, unseen: false, answered_at: at(-1), invited_at: at(-2), ended_by: null, ...change }) as Match;
const asSub = { sub: null, school };
const meeting = (change: Partial<Meeting> = {}): Meeting => ({ offered: [at(4), at(28)], link: 'https://zoom.us/j/1', picked: null, refused_at: null, done_at: null, skipped_at: null, ...change });
const talked = { interview: meeting({ picked: at(-3), done_at: at(-2) }) };
const checked = { ...talked, check: { ordered_at: at(-2), company: 'Clear', finished_on: '2027-01-11', saved_at: at(-1) } };

test('every step has one next thing, and it waits for one of the two', () => {
  const steps: [Partial<Match>, string, boolean, boolean, number][] = [
    [{}, 'offer', true, false, 1],
    [{ interview: meeting() }, 'pick', false, true, 1],
    [{ interview: meeting({ refused_at: at(-1) }) }, 'offer', true, false, 1],
    [{ interview: meeting({ offered: [at(-1)] }) }, 'offer', true, false, 1],
    [{ interview: meeting({ picked: at(4) }) }, 'set', false, false, 2],
    [{ interview: meeting({ picked: at(-1) }) }, 'over', true, false, 2],
    [talked, 'order', true, false, 2],
    [{ ...talked, check: { ordered_at: at(-1), company: null, finished_on: null, saved_at: null } }, 'running', false, true, 2],
    [checked, 'offer', true, false, 3],
    [{ ...checked, visit: meeting({ link: null }) }, 'pick', false, true, 3],
    [{ ...checked, visit: meeting({ picked: at(4) }) }, 'set', false, false, 4],
    [{ ...checked, visit: meeting({ offered: [], skipped_at: at(-1) }) }, 'hire', true, false, 4],
    [{ ...checked, visit: meeting({ picked: at(-3), done_at: at(-1) }) }, 'hire', true, false, 4],
  ];
  for (const [change, kind, schoolTurn, subTurn, done] of steps) {
    const forSchool = nextOf(talking(change), NOW)!;
    const forSub = nextOf(talking({ ...change, ...asSub }), NOW)!;
    assert.deepEqual([forSchool.kind, forSchool.yours, forSub.kind, forSub.yours], [kind, schoolTurn, kind, subTurn], JSON.stringify(change));
    assert.equal(stepsDone(talking(change)), done);
  }
  assert.equal(nextOf(talking({ status: 'bench' }), NOW), null);
  assert.equal(nextOf(talking({ interview: meeting({ refused_at: at(-1) }) }), NOW)!.title, 'Sam needs another time');
  assert.equal(nextOf(talking({ interview: meeting() }), NOW)!.line, 'You offered today at 4:00 PM or tomorrow at 4:00 PM.');
  assert.ok(isYourTurn(talking({ status: 'invited', ...asSub }), NOW));
});

test('the bar over a chat has a button only when there is something to do', () => {
  const steps: [Partial<Match>, string | null, string | null][] = [
    [{}, 'Pick times', null],
    [{ interview: meeting() }, null, 'See times'],
    [{ interview: meeting({ picked: at(4) }) }, null, null],
    [{ interview: meeting({ picked: at(0.1) }) }, 'Join', 'Join'],
    [{ interview: meeting({ picked: at(-1) }) }, 'Answer', null],
    [talked, 'Start', null],
    [{ ...talked, check: { ordered_at: at(-1), company: null, finished_on: null, saved_at: null } }, 'Save result', 'See how'],
    [checked, 'Pick times', null],
    [{ ...checked, visit: meeting({ link: null }) }, null, 'See times'],
    // A visit has no link, however close it is.
    [{ ...checked, visit: meeting({ link: null, picked: at(0.1) }) }, null, null],
    [{ ...checked, visit: meeting({ offered: [], skipped_at: at(-1) }) }, 'Finish up', null],
  ];
  for (const [change, forSchool, forSub] of steps) {
    const labels = [talking(change), talking({ ...change, ...asSub })].map((one) => buttonOf(one, NOW)?.label ?? null);
    assert.deepEqual(labels, [forSchool, forSub], JSON.stringify(change));
  }
  assert.equal(buttonOf(talking({ status: 'bench' }), NOW), null);
});

test('the link opens a little early and not all day', () => {
  assert.equal(canJoin(meeting({ picked: at(1) }), NOW), false);
  assert.equal(canJoin(meeting({ picked: at(0.2) }), NOW), true);
  assert.equal(canJoin(meeting({ picked: at(-0.5) }), NOW), true);
  assert.equal(canJoin(meeting({ picked: at(-1) }), NOW), false);
  assert.equal(canJoin(meeting({ picked: at(0), done_at: at(0) }), NOW), false);
});

test('only video services, with or without the start of the link', () => {
  for (const link of ['https://us02web.zoom.us/j/12?pwd=a', 'meet.google.com/abc-defg-hij', ' https://teams.live.com/meet/1 ', 'https://facetime.apple.com/join#v=1']) {
    assert.equal(checkVideoLink(link), null, link);
  }
  for (const link of ['', 'zoom', 'http://zoom.us/j/1', 'https://zoom.us.evil.test/j/1', 'https://zoom.us@evil.test/j', 'https://notzoom.us/j/1', 'https://zoom.us/']) {
    assert.ok(checkVideoLink(link), link);
  }
  assert.equal(videoLink(' meet.google.com/abc '), 'https://meet.google.com/abc');
});

test('times in plain words', () => {
  assert.equal(whenWords(at(4), NOW), 'today at 4:00 PM');
  assert.equal(whenWords(new Date(2027, 0, 20, 9, 30).toISOString(), NOW), 'Wed, Jan 20 at 9:30 AM');
  assert.deepEqual(daysAhead(NOW, 3).map(({ top, number }) => `${top} ${number}`), ['Today 12', 'Wed 13', 'Thu 14']);
  const today = slotsOf(new Date(NOW), NOW);
  assert.deepEqual(today.map(({ title }) => title), ['Afternoon', 'Evening']);
  assert.equal(whenWords(today[0].times[0], NOW), 'today at 12:30 PM');
  assert.equal(slotsOf(new Date(2027, 0, 13), NOW).flatMap(({ times }) => times).length, 28);
  assert.deepEqual(slotsOf(new Date(NOW), new Date(2027, 0, 12, 22).getTime()), []);
});

test('a typed date', () => {
  assert.equal(formatDate('01162027'), '01/16/2027');
  assert.equal(formatDate('1/'), '01');
  assert.equal(formatDate('01/7'), '01/07');
  assert.equal(dateOf('01/16/27'), '2027-01-16');
  assert.equal(dateOf('02/30/2027'), null);
  assert.equal(dateWords('2027-01-16'), 'Jan 16');
  assert.equal(checkFinished('01/12/2027', NOW), null);
  for (const bad of ['', '01/2027', '01/13/2027', '01/05/2026']) assert.ok(checkFinished(bad, NOW), bad);
});

test('a chat puts pages together, says how a message is going, and names the days', () => {
  const said = (place: number, mine: boolean, hours: number): Message => ({ id: `m${place}`, place, mine, body: `${place}`, at: at(hours) });
  const all = join([said(3, true, -1), said(1, false, -24)], [said(2, true, -1.01), said(3, true, -1)]);
  assert.deepEqual(all.map(({ place }) => place), [1, 2, 3]);
  const lines = linesOf(all, [], NOW).reverse();
  assert.deepEqual(lines.map((line) => (line.kind === 'day' ? line.label : `${line.body}${line.last ? '.' : ''}${line.state ?? ''}`)), ['Yesterday', '1.', 'Today', '2', '3.sent']);
  // It arrived, but the answer got lost. It must not show twice.
  const unsent = [{ id: 'm3', body: '3', at: at(-1), state: 'failed' as const }, { id: 'new', body: 'New', at: at(0), state: 'sending' as const }];
  assert.deepEqual(linesOf(all, unsent, NOW).filter(({ kind }) => kind === 'message').map((line) => line.key), ['new', 'm3', 'm2', 'm1']);
  assert.match(newId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('words in and about a chat', () => {
  assert.ok(hasSsn('mine is 123-45-6789'));
  assert.equal(hasSsn('call 512-555-0142 or 1234-56-78901'), false);
  assert.equal(lastWords(talking({ last: { body: 'See you\nthen', mine: false, at: at(0) } })), 'Sam: See you then');
  assert.equal(lastWords(talking({ ...asSub, last: { body: 'Hi', mine: true, at: at(0) } })), 'You: Hi');
  assert.equal(answerForCheck('Sam Lee', null), 'For the background check: Sam Lee');
  assert.equal(addressOf(school), null);
  assert.equal(addressOf({ ...school, street: '12 Oak Street', street2: null, state: 'TX', zip: '78702' }), '12 Oak Street, Austin, TX 78702');
  assert.equal(hasChat(talking({ status: 'ended' })), true);
  assert.equal(hasChat(talking({ status: 'ended', answered_at: null })), false);
});

test('a yes is news once, and the bench is news for the sub', () => {
  assert.equal(matchNews([talking({ unseen: true })]).length, 1);
  assert.equal(matchNews([talking({ unseen: true, last: { body: 'Hi', mine: false, at: at(0) } })]).length, 0);
  const joined = [talking({ ...asSub, status: 'bench', unseen: true, benched_at: at(-1) })];
  assert.equal(matchNews(joined, [], NOW)[0].href, '/chat/m/bench');
  // A message or a renewed check later on doesn't make joining news again, and neither does a new phone.
  assert.deepEqual(matchNews(joined, [benchKey('m')], NOW), []);
  assert.deepEqual(matchNews(joined, [], NOW + 20 * 24 * HOUR), []);
  assert.equal(benchMoment(1, true, []), 'first');
  assert.equal(benchMoment(1, true, ['first-bench']), 'every_day');
  assert.equal(benchMoment(3, false, []), 'one_more');
});
