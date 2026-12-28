import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account } from '@/lib/account';
import { checkPublicWords, hasContact } from '@/lib/contact';
import { explain, isExpected } from '@/lib/errors';
import { dueMoments, momentWords, newsOf } from '@/lib/moments';
import { checkMonth, formatMonth, monthEnd, monthWords } from '@/lib/month';
import { counts, headline, levelOf, nextStep, partsDone, scoreOf } from '@/lib/profile';
import { credentialInWords, credentialName, credentialState, yearsWords } from '@/lib/profile-options';
import { evenRows } from '@/lib/rows';

const TODAY = '2026-12-26';
const place = (changes: object = {}) => ({ id: 'p1', title: 'Camp leader', years: '1_3', created_at: '2026-01-01', vouch: null, ...changes });
const card = (changes: object = {}) => ({ id: 'c1', kind: 'cpr', title: null, status: 'added', good_until: null, ...changes });

function sub({ places = [], credentials = [], ...changes }: { places?: object[]; credentials?: object[]; great_at?: string[]; hello?: string } = {}) {
  return { sub: { great_at: [], hello: null, ...changes }, places, credentials } as unknown as Account;
}
const strengths = { great_at: ['art'], hello: 'Hi!' };

test('the score adds up, and has a name', () => {
  const score = (who: Account) => scoreOf(partsDone(who, TODAY));
  assert.equal(score(sub()), 40);
  assert.equal(score(sub({ places: [place(), place()] })), 60);
  assert.equal(score(sub({ great_at: ['art'] })), 40, 'subjects need a hello too');
  assert.equal(score(sub(strengths)), 60);
  assert.equal(score(sub({ ...strengths, places: [place()], credentials: [card()] })), 100);
  assert.deepEqual([0, 40, 60, 80, 100].map(levelOf), ['Basic', 'Basic', 'Strong', 'Strong', 'Standout']);
});

test('a credential only counts while it could be true', () => {
  assert.equal(counts(card({ status: 'waiting' }) as never, TODAY), true);
  assert.equal(counts(card({ status: 'not_confirmed' }) as never, TODAY), false);
  assert.equal(counts(card({ status: 'checked', good_until: '2026-11-30' }) as never, TODAY), false);
  assert.equal(credentialState(card({ status: 'checked', good_until: TODAY }), TODAY), 'checked', 'the last day still counts');
  assert.equal(credentialName({ kind: 'other', title: 'Water safety' }), 'Water safety');
  assert.equal(credentialName({ kind: 'certificate', title: 'Texas' }), 'Certificate');
  assert.equal(credentialInWords({ kind: 'first_aid', title: null }), 'first aid card');
  assert.equal(credentialInWords({ kind: 'other', title: 'Water safety' }), 'Water safety');
});

test('the next step is what went wrong, then what schools care about most', () => {
  const next = (who: Account) => nextStep(who, TODAY);
  assert.deepEqual(next(sub()), { kind: 'part', part: 'experience' });
  assert.deepEqual(next(sub({ places: [place()] })), { kind: 'part', part: 'credentials' });
  assert.deepEqual(next(sub({ places: [place()], credentials: [card()] })), { kind: 'part', part: 'strengths' });
  assert.deepEqual(next(sub({ ...strengths, credentials: [card()] })), { kind: 'part', part: 'experience' });
  assert.deepEqual(next(sub({ ...strengths, places: [place()], credentials: [card()] })), { kind: 'done' });
  const old = card({ status: 'checked', good_until: '2026-11-30' });
  assert.deepEqual(next(sub({ credentials: [card(), old] })), { kind: 'fix', name: 'CPR card' });
  assert.deepEqual(next(sub({ places: [place()], credentials: [card({ status: 'not_confirmed' })] })), { kind: 'fix', name: 'CPR card' });
});

test('schools read the longest job first', () => {
  assert.equal(headline([]), null);
  const teacher = place({ title: '2nd grade teacher', years: '8_plus' });
  assert.equal(headline([place(), teacher] as never), '2nd grade teacher, 8+ years');
  const newer = place({ title: 'Nanny', created_at: '2026-06-01' });
  assert.equal(headline([place(), newer] as never), 'Nanny, 1 to 3 years');
  assert.equal(headline([place({ years: 'under_1' })] as never), 'Camp leader, under 1 year');
  assert.equal(yearsWords('something new'), '');
});

test('each celebration plays once, biggest first', () => {
  const first = dueMoments(sub({ places: [place()] }), [], TODAY).map((moment) => moment.key);
  assert.deepEqual(first, ['strong', 'part:experience']);
  assert.deepEqual(dueMoments(sub(), [], TODAY), [], 'the basics were celebrated when they got in');
  // Removing the job and adding it back is not news.
  assert.deepEqual(dueMoments(sub({ places: [place({ id: 'p2' })] }), first, TODAY), []);

  const vouched = place({ vouch: { id: 'v1', name: 'Dana', vouched_at: 'now' } });
  const full = sub({ ...strengths, places: [vouched], credentials: [card({ status: 'checked' })] });
  const due = dueMoments(full, first, TODAY);
  assert.deepEqual(due.map((moment) => moment.kind), ['standout', 'vouched', 'checked', 'part', 'part']);
  assert.equal(momentWords(due[1], 100), 'Dana vouched for you.');
  assert.equal(momentWords(due[2], 100), 'CPR is checked.');
});

test('good news is two lines at most, however much there is', () => {
  const vouch = (id: string, name: string, title: string) => place({ id, title, vouch: { id, name, vouched_at: 'now' } });
  const checked = (id: string, kind: string) => card({ id, kind, status: 'checked' });
  const news = (places: object[], credentials: object[] = []) =>
    newsOf(dueMoments(sub({ places, credentials } as never), [], TODAY)).map(({ kind, title, line }) => [kind, title, line]);

  assert.deepEqual(news([place()]), [], 'a new job is not news');
  assert.deepEqual(news([vouch('1', 'Dana', 'Nanny')], [checked('a', 'cpr')]), [
    ['vouched', 'Dana vouched for you', 'Nanny'],
    ['checked', 'CPR is checked', 'It has a green check now'],
  ]);
  assert.deepEqual(news([vouch('1', 'Dana', 'Nanny'), vouch('2', 'Dana', 'Camp leader')]), [['vouched', 'Dana vouched for you', 'Nanny, camp leader']]);
  assert.deepEqual(news([vouch('1', 'Dana', 'Nanny'), vouch('2', 'Lee', 'Tutor'), vouch('3', 'Sam', 'Coach')], [checked('a', 'certificate'), checked('b', 'first_aid')]), [
    ['vouched', '3 people vouched for you', 'Dana, Lee and Sam'],
    ['checked', '2 credentials are checked', 'Certificate, first aid'],
  ]);
});

test('someone asked but not vouching is never news', () => {
  const asked = place({ vouch: { id: 'v1', name: 'Dana', sent_at: 'now', vouched_at: null } });
  assert.deepEqual(dueMoments(sub({ places: [asked] }), ['strong', 'part:experience'], TODAY), []);
});

// The same list as the database test, so the two rules can't drift apart.
test('contact details are found, and normal words are left alone', () => {
  for (const words of ['I love read-alouds.', 'Ages 3-5, 6-7, 8-10 and 11-14', 'I taught from 2019-2024', 'Calm. Kind. Commuter.']) {
    assert.equal(hasContact(words), false, words);
  }
  for (const words of ['Call 512 555 0142 x', '(512) 555-0142', 'sam@mail.test', 'find me @samlee', 'samlee.com', 'www.sam', 'https://x']) {
    assert.equal(hasContact(words), true, words);
  }
  assert.match(checkPublicWords('sam@mail.test', 'Empty')!, /Leave out/);
  assert.equal(checkPublicWords('  ', 'Empty'), 'Empty');
});

test('the month on a card formats as it is typed', () => {
  assert.deepEqual(['1', '11', '112', '112027', '3', '327', '1/27', '11/2027', ''].map(formatMonth), ['1', '11', '11/2', '11/2027', '03', '03/27', '01/27', '11/2027', '']);
  assert.equal(monthEnd('11/2027'), '2027-11-30');
  assert.equal(monthEnd('02/28'), '2028-02-29');
  assert.equal(monthEnd('13/2027'), null);
  assert.equal(monthWords('2027-11-30'), 'Nov 2027');
  assert.equal(checkMonth('', TODAY), null);
  assert.equal(checkMonth('12/2026', TODAY), null);
  assert.match(checkMonth('11/2026', TODAY)!, /passed/);
  assert.match(checkMonth('11/2', TODAY)!, /like 11\/2027/);
});

test('every answer about vouching says what to do, and none reaches the team', () => {
  for (const hint of ['too_many', 'too_many_emails', 'too_soon', 'already_asked', 'email_not_sent']) {
    assert.doesNotMatch(explain({ hint, status: 400 }), /Something went wrong/, hint);
    assert.equal(isExpected({ hint }), true, hint);
  }
});

test('badges sit in even rows, with none left over on its own', () => {
  const rows = (count: number, most = 3) => evenRows(Array.from({ length: count }, (_, i) => i), most).map((row) => row.length);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7, 8, 9].map((count) => rows(count)), [[], [1], [2], [3], [2, 2], [3, 2], [3, 2, 2], [3, 3, 2], [3, 3, 3]]);
  assert.deepEqual(rows(5, 2), [2, 2, 1]);
  assert.deepEqual(evenRows(['a', 'b', 'c', 'd'], 3), [['a', 'b'], ['c', 'd']], 'nothing is lost or moved');
});
