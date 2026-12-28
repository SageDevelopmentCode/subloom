import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account } from '@/lib/account';
import { checkedOf, dayStates, resultLine, resultTags, viewOf, type ViewCredential, type ViewPlace } from '@/lib/school-view';

const TODAY = '2026-12-27';
const card = (kind: string, changes: object = {}) => ({ id: kind, kind, title: null, status: 'checked', good_until: null, ...changes }) as ViewCredential;
const place = (vouched = false, changes: object = {}) =>
  ({ id: 'p', kind: 'camp', title: 'Camp leader', years: '1_3', age_groups: ['6-7'], created_at: '2026-01-01', vouched, place_name: null, ...changes }) as ViewPlace;
const tags = (credentials: ViewCredential[], places: ViewPlace[] = []) => resultTags(credentials, places, TODAY).map(({ label }) => label);

test('search shows three tags at most, the strongest first', () => {
  assert.deepEqual(tags([]), ['ID matched', 'New']);
  assert.deepEqual(tags([card('cpr')]), ['CPR', 'ID matched', 'New']);
  assert.deepEqual(tags([card('cpr')], [place(true), place()]), ['CPR', '1 vouched', 'ID matched']);
  const many = [card('certificate'), card('cpr'), card('first_aid'), card('degree')];
  assert.deepEqual(tags(many), ['Certificate', 'CPR', 'First aid']);
  assert.deepEqual(tags(many, [place(true), place(true)]), ['Certificate', 'CPR', '2 vouched']);
});

test('a name they typed goes after the ones every school knows', () => {
  assert.deepEqual(tags([card('other', { title: 'Early childhood diploma' }), card('cpr')], [place(true)]), ['CPR', 'Early childhood diploma', '1 vouched']);
});

test('only what our team checked, and is still good, looks checked', () => {
  const doubtful = [
    card('cpr', { status: 'added' }),
    card('degree', { status: 'waiting' }),
    card('certificate', { status: 'not_confirmed' }),
    card('first_aid', { good_until: '2026-12-26' }),
  ];
  assert.deepEqual(tags(doubtful), ['ID matched', 'New']);
  assert.deepEqual(checkedOf(doubtful, TODAY).map(({ key }) => key), ['id']);
});

test('the line is their longest job, or the work they signed up with', () => {
  assert.equal(resultLine([place()], ['teacher']), 'Camp leader, 1 to 3 years');
  assert.equal(resultLine([], ['teacher', 'tutor']), 'Teacher, tutor or coach');
  assert.equal(resultLine([], ['other']), 'Other work with kids');
});

test('a day is free all day, half of it, or not at all', () => {
  const days = dayStates({ mornings: ['mon', 'tue'], afternoons: ['mon', 'fri'] });
  assert.equal(days.map(({ letter }) => letter).join(''), 'MTWTF');
  assert.deepEqual(days.map(({ free }) => free), ['all', 'half', 'none', 'none', 'half']);
});

test('a sub sees the same as a school does, and never what we could not confirm', () => {
  const account = {
    profile: { full_name: 'Sam Rivera' },
    sub: { id: 's', hourly_rate: 25, free_mornings: ['mon'], free_afternoons: [], age_groups: ['6-7'], experience: ['teacher'], training: ['cpr'], great_at: [], hello: null },
    places: [{ id: 'p', kind: 'classroom', age_groups: ['6-7'], title: 'Teacher', place_name: 'Hidden Oak', years: '8_plus', created_at: '2026-01-01', vouch: { vouched_at: 'now', name: 'Pat Boss' } }],
    credentials: [card('cpr', { number: 'SECRET' }), card('degree', { status: 'waiting' }), card('certificate', { status: 'not_confirmed' }), card('first_aid', { good_until: '2026-01-31' })],
  } as unknown as Account;
  const view = viewOf(account, TODAY)!;
  assert.equal(view.name, 'Sam R.');
  assert.deepEqual(view.credentials.map(({ kind, status }) => [kind, status]), [['cpr', 'checked'], ['degree', 'added']]);
  assert.deepEqual(view.places, [
    { id: 'p', kind: 'classroom', title: 'Teacher', years: '8_plus', age_groups: ['6-7'], created_at: '2026-01-01', vouched: true, place_name: null },
  ]);
  assert.doesNotMatch(JSON.stringify(view), /Rivera|Hidden Oak|Pat Boss|SECRET/);
});
