import assert from 'node:assert/strict';
import { test } from 'node:test';

import { benchWords, biggestGap, findButton, freeCounts, greeting, onBench, onTheirWay } from '@/lib/bench';
import { hasContact } from '@/lib/contact';
import { filterWords, foundWords, looser, searchArgs, startFilters, type Filters } from '@/lib/find';
import {
  dayNames, daysLeft, firstMessage, inOrder, MESSAGE_MAX, openMatchWith, reasonWords, timeLeft, whereItStands, type Match,
} from '@/lib/match';
import { matchNews } from '@/lib/match-moments';
import type { SubView } from '@/lib/school-view';
import type { Day } from '@/lib/week';

const start = startFilters({ age_min: 4, age_max: 11 });
const sub = (name: string, mornings: Day[], afternoons: Day[] = mornings) => ({ id: name, name, rate: 25, mornings, afternoons }) as SubView;

test('a school starts with its own ages', () => {
  assert.deepEqual(start, { days: [], ages: { min: 4, max: 11 }, must: [], within: 10, topRate: null });
  assert.equal(startFilters({ age_min: null, age_max: null }).ages, null);
  assert.equal(startFilters(undefined).ages, null);
});

test('the filters read as one line', () => {
  assert.equal(filterWords(start), '10 miles · ages 4 to 11');
  assert.equal(filterWords({ ...start, ages: { min: 5, max: 5 }, topRate: 30, must: ['first_aid', 'cpr'] }), '10 miles · age 5 · up to $30 · CPR, first aid');
  assert.equal(filterWords({ ...start, ages: null, within: 20 }), '20 miles');
});

test('only what was asked for is sent', () => {
  assert.deepEqual(searchArgs({ ...start, ages: null }), { days: [], must: [], within: 10 });
  assert.deepEqual(searchArgs({ ...start, topRate: 30 }), { days: [], must: [], within: 10, age_from: 4, age_to: 11, top_rate: 30 });
});

test('no results always offers less, the smallest change first', () => {
  const strict: Filters = { ...start, days: ['tue'], must: ['cpr'], topRate: 20 };
  assert.deepEqual(looser(strict).map(({ label }) => label), [
    'Look within 20 miles', 'Look at any rate', 'Look without must-haves', 'Look on any day', 'Look for any age', 'Show everyone near you',
  ]);
  assert.deepEqual(looser(strict)[0].filters, { ...strict, within: 20 });
  assert.deepEqual(looser({ days: [], ages: null, must: [], within: 20, topRate: null }), []);
  assert.equal(looser({ days: [], ages: null, must: [], within: 10, topRate: null }).length, 1);
});

test('results say how many, and for which days', () => {
  assert.equal(foundWords(1, []), '1 sub near you');
  assert.equal(foundWords(7, ['thu', 'mon']), '7 subs free Mon or Thu');
});

test('the bench counts half days and points at the thinnest day', () => {
  const bench = [sub('Sam', ['mon', 'thu'], ['mon']), sub('Dana', ['mon', 'tue', 'wed'])];
  assert.deepEqual(freeCounts(bench).map(({ count }) => count), [2, 1, 1, 1, 0]);
  assert.deepEqual(biggestGap(bench), { day: 'fri', label: 'Find a Friday sub' });
  assert.equal(biggestGap([sub('Sam', ['mon', 'tue', 'wed', 'thu', 'fri'])])?.day, 'mon');
  assert.equal(biggestGap([sub('A', ['mon', 'tue', 'wed', 'thu', 'fri']), sub('B', ['mon', 'tue', 'wed', 'thu', 'fri'])]), null);
});

test('the greeting follows the clock', () => {
  assert.deepEqual([greeting('Kim', 8), greeting('Kim', 12), greeting('', 19)], ['Good morning, Kim', 'Good afternoon, Kim', 'Good evening']);
});

const NOW = Date.parse('2026-12-27T12:00:00Z');
const match = (changes: Partial<Match> = {}): Match => ({
  id: 'm', status: 'invited', days: ['thu'], reasons: ['same_day'], message: 'Hi', rate: 25,
  invited_at: '2026-12-27T11:00:00Z', expires_at: '2027-01-01T11:00:00Z',
  answered_at: null, benched_at: null, ended_at: null, ended_by: null, emailed: true, unseen: false,
  sub: sub('Sam R.', ['thu']), school: null, ...changes,
});
const asSub = { sub: null, school: { name: 'Oak Street School' } as Match['school'] };

test('time left never says less than there is', () => {
  assert.equal(daysLeft(match(), NOW), 5);
  assert.equal(timeLeft(match(), NOW), '5 days to answer');
  assert.equal(timeLeft(match({ expires_at: '2026-12-27T13:00:00Z' }), NOW), 'Last day to answer');
  assert.equal(daysLeft(match({ expires_at: '2026-12-27T11:00:00Z' }), NOW), 0);
});

test('days and reasons read as words', () => {
  assert.equal(dayNames(['thu', 'mon']), 'Mondays and Thursdays');
  assert.equal(dayNames(['mon', 'tue', 'wed', 'thu', 'fri']), 'any weekday');
  assert.equal(reasonWords(['planned', 'same_day']), 'same-day call-outs and planned days off');
});

test('the first message fits, follows the days, and holds no way around us', () => {
  const asking = { subName: 'Sam R.', ages: { min: 4, max: 11 }, styles: ['projects'], days: ['thu'] as Day[] };
  assert.equal(firstMessage(asking), 'Hi Sam! We teach ages 4 to 11 and love projects. Could you be our Thursday sub?');
  assert.equal(firstMessage({ ...asking, ages: null, styles: ['other'], days: ['mon', 'fri'] }), 'Hi Sam! Could you sub for us on Mondays and Fridays?');
  for (const style of ['montessori', 'classical', 'faith', 'nature']) {
    const words = firstMessage({ ...asking, styles: [style], days: ['mon', 'tue', 'wed', 'thu', 'fri'] });
    assert.ok(words.length <= MESSAGE_MAX && !hasContact(words), words);
  }
});

test('both sides read where it stands', () => {
  assert.equal(whereItStands(match(), NOW), 'Invited. 5 days to answer');
  assert.equal(whereItStands(match(asSub), NOW), 'Wants you on their bench. 5 days to answer');
  assert.equal(whereItStands(match({ status: 'declined' }), NOW), "Sam can't right now");
  assert.equal(whereItStands(match({ status: 'ended', ended_by: 'school' }), NOW), 'You took the invite back');
  assert.equal(whereItStands(match({ ...asSub, status: 'ended', ended_by: 'school' }), NOW), 'They took the invite back');
  assert.equal(whereItStands(match({ status: 'ended', ended_by: 'sub', answered_at: 'x' }), NOW), 'Sam ended this');
  assert.equal(whereItStands(match({ status: 'ended', ended_by: 'team' }), NOW), 'No longer on Subloom');
});

test('what needs an answer comes first, and what is over goes last', () => {
  const list = [
    match({ id: 'over', status: 'declined', answered_at: '2026-12-27T11:59:00Z' }),
    match({ id: 'waiting', invited_at: '2026-12-27T11:30:00Z' }),
    match({ id: 'yes', status: 'talking', answered_at: '2026-12-27T11:10:00Z', unseen: true }),
  ];
  const { open, over } = inOrder(list, NOW);
  assert.deepEqual(open.map(({ id }) => id), ['yes', 'waiting']);
  assert.deepEqual(over.map(({ id }) => id), ['over']);
  assert.equal(openMatchWith(list, 'Sam R.')?.id, 'waiting');
});

test('a yes and an open invite are news, and a no is not', () => {
  assert.deepEqual(matchNews([match({ status: 'talking', unseen: true })]), [
    { key: 'yes:m', kind: 'yes', title: 'Sam said yes', line: 'See what comes next', href: '/chat/m' },
  ]);
  assert.equal(matchNews([match({ ...asSub })])[0].title, 'Oak Street School wants you');
  assert.deepEqual(matchNews([match(), match({ status: 'declined', unseen: true }), match({ status: 'talking' })]), []);
});

test('the bench says where it stands and offers the one thing that fits', () => {
  const all: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
  assert.equal(benchWords([], false).title, 'No subs on your bench yet');
  assert.equal(benchWords([], true).line, null);
  assert.deepEqual(benchWords([sub('Sam', ['mon', 'tue', 'wed', 'fri'])], true), { title: '1 sub on your bench', line: null });
  assert.deepEqual(benchWords([sub('A', all), sub('B', all)], false), { title: '2 subs on your bench', line: null });

  assert.deepEqual(findButton([], false), { label: 'Find your first sub', quiet: false });
  assert.deepEqual(findButton([], true), { label: 'Find more subs', quiet: true });
  assert.deepEqual(findButton([sub('Sam', ['mon', 'tue', 'wed', 'fri'])], true), { label: 'Find a Thursday sub', day: 'thu', quiet: false });
  assert.deepEqual(findButton([sub('A', all), sub('B', all)], false), { label: 'Find more subs', quiet: true });
});

test('on the way: whoever needs the school first, then whoever is closest', () => {
  const past = '2026-12-26T12:00:00Z';
  const talked = { offered: [past], link: null, picked: past, refused_at: null, done_at: past, skipped_at: null };
  const going = { status: 'talking', answered_at: past } as const;
  const list = [
    match({ id: 'invited' }),
    match({ id: 'waiting', ...going, interview: { ...talked, offered: ['2026-12-28T12:00:00Z'], picked: null, done_at: null } }),
    match({ id: 'bench', status: 'bench' }),
    match({ id: 'start', ...going }),
    match({ id: 'check', ...going, interview: talked }),
    match({ id: 'no', status: 'declined' }),
  ];
  assert.deepEqual(onTheirWay(list, NOW).map(({ id }) => id), ['check', 'start', 'waiting', 'invited']);
});

test('everyone keeps their own flower when another sub joins', () => {
  // The newest invite comes first from the server.
  const list = [
    match({ id: 'theo', status: 'bench', benched_at: '2026-12-27T11:00:00Z' }),
    match({ id: 'june' }),
    match({ id: 'omar', status: 'bench', benched_at: '2026-12-26T11:00:00Z' }),
  ];
  assert.deepEqual(onBench(list).map(({ id }) => id), ['omar', 'theo']);
});
