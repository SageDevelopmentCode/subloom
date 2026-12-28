import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account, School } from '@/lib/account';
import { moveAge } from '@/lib/ages';
import { createErrorQueue, type Report } from '@/lib/error-queue';
import { describe, explain, isExpected, markCodeNotSent, withAnswer } from '@/lib/errors';
import { landing } from '@/lib/next-route';
import { flightAt, OPENINGS, progress } from '@/lib/opening';
import { firstUnfinished, isStepDone, progressAt, questionAfter, QUESTIONS, stepStart, type QuestionId } from '@/lib/questions';
import { shiftPay, clampRate } from '@/lib/rate';
import { SENT } from '@/lib/just-sent';
import { agesWords, inLine, publicName, toggleTraining } from '@/lib/sub-options';
import { subFlow, SUB_QUESTIONS } from '@/lib/sub-questions';
import { toggleDay, toggleHalf, weekWords, type Day } from '@/lib/week';
import { checkSubZip, zipState } from '@/lib/zip-state';
import { cropBox } from '@/lib/crop-box';
import { checkCity, checkEmail, checkKnownEmail, checkPhone, checkReferenceEmail, checkStreet, checkZip, formatPhone, formatZip, phoneDigits } from '@/lib/validate';

const profile = { id: 'u', role: 'school', full_name: 'Kim', phone: '+15550100142', terms_accepted_at: 'now' };
const school = {
  id: 's',
  status: 'draft',
  name: 'Oak',
  street: '12 Oak St',
  city: 'Austin',
  state: 'TX',
  zip: '78701',
  kid_count: '1-10',
  age_min: 4,
  age_max: 11,
  teaching_styles: ['faith'],
  proof_type: 'lease',
  proof_by_video: false,
  owner_role: 'owner',
  id_by_video: false,
  id_has_back: true,
  id_photo_consent_at: 'now',
  accreditation: null,
  hiring_terms_accepted_at: null,
};
const papers = (...kinds: string[]) => kinds.map((kind) => ({ kind, path: `u/${kind}` }));

function account(changes: { profile?: object; school?: object | null; documents?: object[] } = {}): Account {
  return {
    profile: { ...profile, ...changes.profile },
    school: changes.school === null ? null : ({ ...school, ...changes.school } as unknown as School),
    sub: null,
    references: [],
    places: [],
    credentials: [],
    documents: changes.documents ?? papers('proof', 'id_front', 'id_back', 'selfie'),
  } as unknown as Account;
}

test('new people pick who they are', () => {
  assert.deepEqual(landing(null), ['/start']);
  assert.deepEqual(landing(account({ profile: { role: null }, school: null })), ['/start']);
});

test('an unfinished sign-up opens at its first unanswered question', () => {
  assert.deepEqual(landing(account({ profile: { full_name: null }, school: null })), ['/start', '/school/account/name']);
  assert.deepEqual(landing(account({ profile: { phone: null }, school: null })), ['/start', '/school/account/mobile']);
  assert.deepEqual(landing(account({ school: null })), ['/school/checklist', '/school/details/name']);
  assert.deepEqual(landing(account({ school: { zip: null } })), ['/school/checklist', '/school/details/address']);
  assert.deepEqual(landing(account({ documents: [] })), ['/school/checklist', '/school/proof/file']);
  assert.deepEqual(landing(account({ documents: papers('proof', 'id_front', 'selfie') })), [
    '/school/checklist',
    '/school/person/photos',
  ]);
  assert.deepEqual(landing(account()), ['/school/checklist', '/school/hiring/accredited']);
  assert.deepEqual(landing(account({ school: { accreditation: 'no' } })), ['/school/checklist', '/school/hiring/send']);
});

/** Answers every question in turn and lists the screens someone would see. */
function walk(who: Account, from: QuestionId): string[] {
  const seen: string[] = [from];
  for (let next = questionAfter(who, from); next && next.id !== 'send'; next = questionAfter(who, next.id)) {
    if (seen.includes(next.id)) break;
    seen.push(next.id);
  }
  return seen;
}

test('a step is asked in order, then comes whatever is missing', () => {
  assert.deepEqual(walk(account(), 'school-name'), ['school-name', 'address', 'kids', 'ages', 'styles', 'accredited']);
  const nothingLeft = account({ school: { accreditation: 'no', status: 'approved' } });
  assert.equal(questionAfter(nothingLeft, 'styles'), null);
  assert.equal(questionAfter(account({ documents: [] }), 'styles')?.id, 'proof-file');
});

test('answers can take later questions away', () => {
  const passport = account({ school: { id_has_back: false }, documents: papers('proof', 'id_front', 'selfie') });
  assert.equal(firstUnfinished(passport)?.id, 'accredited');
  const video = account({ school: { proof_by_video: true, id_by_video: true, proof_type: null }, documents: [] });
  assert.equal(firstUnfinished(video)?.id, 'accredited');
  assert.equal(questionAfter(video, 'id-check')?.id, 'accredited');
  assert.equal(questionAfter(account({ school: { proof_by_video: true, owner_role: null } }), 'proof')?.id, 'role');
  // Outside Texas there is only the waitlist left.
  assert.equal(firstUnfinished(account({ school: { state: 'OK' } }))?.id, 'send');
  assert.equal(stepStart(account({ school: { state: 'OK' } }), 5), '/school/hiring/send');
});

test('the last step is done once the school is sent', () => {
  assert.equal(isStepDone(account({ school: { accreditation: 'no' } }), 5), false);
  assert.equal(isStepDone(account({ school: { accreditation: 'no', status: 'in_review' } }), 5), true);
});

test('the path only ever grows on the way through', () => {
  const far = QUESTIONS.map((q) => progressAt(account(), q.route)!).map(({ step, part }) => step + part);
  assert.deepEqual(far, [...far].sort((a, b) => a - b));
  assert.equal(new Set(far).size, far.length);
  assert.ok(far.every((at) => at >= 1 && at < 6));
  assert.deepEqual(progressAt(account(), '/school/person/camera'), progressAt(account(), '/school/person/photos'));
  assert.equal(progressAt(account(), '/school/checklist'), null);
});

test('a sent school goes where its status says', () => {
  const at = (status: string) => landing(account({ school: { status } }));
  assert.deepEqual(at('in_review'), ['/school/review']);
  assert.deepEqual(at('waitlist'), ['/school/review']);
  assert.deepEqual(at('needs_more'), ['/school/checklist']);
  assert.deepEqual(at('declined'), ['/school/checklist']);
  assert.deepEqual(at('approved'), ['/home']);
});

test('a phone number formats as it is typed, pasted or deleted', () => {
  assert.equal(formatPhone('555'), '555');
  assert.equal(formatPhone('5550'), '(555) 0');
  assert.equal(formatPhone('+1 555-010-0142'), '(555) 010-0142');
  assert.equal(phoneDigits('(555) 010-01429'), '5550100142');
  assert.equal(checkPhone('(555) 010-0142'), null);
  assert.match(checkPhone('555')!, /10 digits/);
});

test('email and address problems say what to fix', () => {
  assert.equal(checkEmail(' kim@example.com '), null);
  assert.match(checkEmail('kim')!, /needs an @/);
  assert.match(checkEmail('kim@example')!, /after the @/);
  assert.equal(checkStreet('12 Oak St'), null);
  assert.match(checkStreet('Oak St')!, /number and the street/);
  assert.match(checkStreet('78701')!, /number and the street/);
  assert.match(checkCity(' ')!, /city/);
  assert.equal(checkZip('78701'), null);
  assert.equal(checkZip('78701-1234'), null);
  assert.match(checkZip('7870')!, /5 digits/);
  assert.equal(formatZip('787011234'), '78701-1234');
});

test('ages stay in range and never cross', () => {
  const ages = { min: 4, max: 11 };
  assert.deepEqual(moveAge(ages, 'min', 0), { min: 2, max: 11 });
  assert.deepEqual(moveAge(ages, 'min', 15), { min: 11, max: 11 });
  assert.deepEqual(moveAge(ages, 'max', 1), { min: 4, max: 4 });
  assert.deepEqual(moveAge(ages, 'max', 40), { min: 4, max: 18 });
});

test('a photo is cut down to what the viewfinder showed', () => {
  const frame = { width: 360, height: 210 };
  assert.deepEqual(cropBox({ width: 3000, height: 4000 }, frame), { originX: 0, originY: 1125, width: 3000, height: 1750 });
  assert.deepEqual(cropBox({ width: 4000, height: 1000 }, frame), { originX: 1143, originY: 0, width: 1714, height: 1000 });
});

test('a server failure is never blamed on the internet', () => {
  // Supabase gives both of these the same name. Only the status tells them apart.
  const failure = (status: number) => ({ name: 'AuthRetryableFetchError', message: 'It failed', status });
  assert.match(explain(failure(0)), /No connection/);
  assert.match(explain(markCodeNotSent(failure(0))), /No connection/);
  assert.match(explain(new TypeError('Network request failed')), /No connection/);
  assert.match(explain(markCodeNotSent(failure(500))), /could not send your code/);
  assert.match(explain(failure(500)), /on our side/);
  assert.match(explain({ message: 'Connection timed out', status: 504 }), /on our side/);
  assert.match(explain(markCodeNotSent({ status: 429 })), /a lot of tries/);
});

test('every moment of the opening is over before it moves on', () => {
  for (const { length, ...beats } of Object.values(OPENINGS)) {
    for (const [name, beat] of Object.entries(beats)) assert.equal(progress(length, beat), 1, name);
  }
});

test('the bee sets the petal down in the gap just as it clicks in', () => {
  const { flight, click, leave } = OPENINGS.full;
  assert.equal(flight[0] + flight[1], click[0]);
  assert.ok(leave[0] >= click[0]);

  const start = flightAt(0);
  assert.equal(start.x, -1);
  assert.equal(start.loop, 0);

  const end = flightAt(1);
  assert.ok(Math.abs(end.x) < 1e-9 && Math.abs(end.y) < 1e-9);
  // One whole loop, so the bee and the petal end the right way up.
  assert.equal(end.loop, 2 * Math.PI);
});

test('the team only hears about problems people cannot fix', () => {
  assert.ok(isExpected(new TypeError('Network request failed')));
  assert.ok(isExpected({ code: 'P0001', hint: 'locked' }));
  assert.ok(isExpected({ code: 'email_address_invalid', status: 400 }));
  assert.ok(!isExpected(markCodeNotSent({ status: 500 })));
  assert.ok(!isExpected({ code: 'over_email_send_rate_limit', status: 429 }));
  assert.ok(!isExpected(new TypeError('undefined is not a function')));
  assert.ok(!isExpected(null));
});

test('an error is described with its code, or with where it happened', () => {
  assert.deepEqual(describe({ message: 'permission denied', code: '42501' }), { message: 'permission denied', code: '42501' });
  assert.deepEqual(describe({ message: 'It failed', status: 500 }), { message: 'It failed', code: '500' });
  assert.deepEqual(describe('odd'), { message: 'odd' });
  assert.match(describe(new TypeError('x is not a function')).message, /^TypeError: x is not a function\nat /);
});

/** A phone with one person signed in and a connection that can be cut. */
function phone(saved: Record<string, string> = {}) {
  const state = { user: 'kim' as string | null, online: true, sent: [] as Report[], saved };
  const queue = createErrorQueue({
    storage: { getItem: (key) => saved[key] ?? null, setItem: (key, value) => void (saved[key] = value) },
    userId: async () => state.user,
    async send(report) {
      if (!state.online) return 'later';
      state.sent.push(report);
      return 'done';
    },
  });
  return { state, queue, places: () => state.sent.map((report) => report.place) };
}

test('one error passing through two catches is reported once', async () => {
  const { queue, places } = phone();
  const error = new Error('Broke');
  assert.equal(queue.add(error, 'opening'), true);
  assert.equal(queue.add(error, 'saving'), false);
  assert.equal(queue.add(new TypeError('Network request failed'), 'saving'), false);
  await Promise.all([queue.flush(), queue.flush()]);
  assert.deepEqual(places(), ['opening']);
});

test('a report waits for a connection, and for the next launch', async () => {
  const before = phone();
  before.state.online = false;
  before.queue.add(new Error('One'), 'one');
  before.queue.add(new Error('Two'), 'two');
  await before.queue.flush();
  assert.deepEqual(before.places(), []);

  const after = phone(before.state.saved);
  await after.queue.flush();
  await after.queue.flush();
  assert.deepEqual(after.places(), ['one', 'two']);
});

test('a report is never sent as somebody else', async () => {
  const { state, queue, places } = phone();
  queue.add(new Error('Hers'), 'hers', { userId: 'kim' });
  queue.add(new Error('Nobody'), 'nobody');
  state.user = 'lee';
  await queue.flush();
  assert.deepEqual(places(), ['nobody']);
  state.user = 'kim';
  await queue.flush();
  assert.deepEqual(places(), ['nobody', 'hers']);
});

test('a phone keeps the newest reports, and survives a damaged list', async () => {
  const { queue, places } = phone({ 'error-reports': '{oops' });
  for (let i = 0; i < 25; i++) queue.add(new Error(String(i)), String(i));
  await queue.flush();
  assert.equal(places().length, 20);
  assert.equal(places()[19], '24');
});

const sub = {
  id: 'b',
  status: 'draft',
  zip: '78701',
  state: 'TX',
  adult_confirmed_at: 'now',
  terms_accepted_at: 'now',
  experience: ['teacher'],
  age_groups: ['6-7'],
  training: ['none'],
  free_mornings: ['mon'],
  free_afternoons: [],
  miles: 10,
  hourly_rate: 25,
  early_alerts: false,
  id_by_video: false,
  id_has_back: true,
  id_photo_consent_at: 'now',
};

function subAccount(changes: { profile?: object; sub?: object | null; references?: object[]; documents?: object[] } = {}): Account {
  return {
    profile: { ...profile, role: 'sub', full_name: 'Sam Lee', ...changes.profile },
    school: null,
    sub: changes.sub === null ? null : { ...sub, ...changes.sub },
    references: changes.references ?? [{ position: 1 }, { position: 2 }],
    documents: changes.documents ?? papers('id_front', 'id_back', 'selfie'),
  } as unknown as Account;
}

test('an unfinished sub opens at their first unanswered question', () => {
  const at = (changes: Parameters<typeof subAccount>[0]) => landing(subAccount(changes));
  assert.deepEqual(at({ profile: { phone: null }, sub: null }), ['/start', '/sub/account/mobile']);
  assert.deepEqual(at({ sub: null }), ['/start', '/sub/account/zip']);
  assert.deepEqual(at({ sub: { adult_confirmed_at: null } }), ['/start', '/sub/account/zip']);
  assert.deepEqual(at({ sub: { training: [] } }), ['/sub/checklist', '/sub/about/training']);
  assert.deepEqual(at({ sub: { free_mornings: [] } }), ['/sub/checklist', '/sub/week/free']);
  // No is an answer too.
  assert.deepEqual(at({ sub: { early_alerts: null } }), ['/sub/checklist', '/sub/week/alerts']);
  assert.deepEqual(at({ references: [{ position: 1 }] }), ['/sub/checklist', '/sub/references/second']);
  assert.deepEqual(at({ documents: papers('id_front', 'selfie') }), ['/sub/checklist', '/sub/person/photos']);
  assert.deepEqual(at({}), ['/sub/checklist', '/sub/person/send']);
});

test('a sent sub goes where their status says', () => {
  const at = (status: string) => landing(subAccount({ sub: { status } }));
  assert.deepEqual(at('in_review'), ['/sub/review']);
  assert.deepEqual(at('waitlist'), ['/sub/review']);
  assert.deepEqual(at('needs_more'), ['/sub/checklist']);
  assert.deepEqual(at('declined'), ['/sub/checklist']);
  assert.deepEqual(at('approved'), ['/home']);
});

test('outside Texas nobody is asked for an ID or for other people', () => {
  const away = subAccount({ sub: { state: 'OK', id_photo_consent_at: null }, references: [], documents: [] });
  assert.equal(subFlow.questionAfter(away, 'alerts')?.id, 'send');
  assert.equal(subFlow.isStepAsked(away, 4), false);
  assert.equal(subFlow.stepStart(away, 5), '/sub/person/send');
  // Before the ZIP code nobody knows, so the list shows every step.
  assert.equal(subFlow.isStepAsked(subAccount({ sub: null }), 4), true);
});

test('a sub with their photos in is not told the ID step is still to do', () => {
  assert.equal(subFlow.isStepDone(subAccount({ documents: papers('id_front') }), 5), false);
  assert.equal(subFlow.isStepDone(subAccount(), 5), true);
  assert.equal(subFlow.firstUnfinished(subAccount())?.id, 'send', 'sending is still what comes next');
});

test('a sub is asked everything in order, and the path only grows', () => {
  const order = SUB_QUESTIONS.map((q) => q.id);
  for (const [i, id] of order.slice(0, -1).entries()) {
    const blank = subAccount({ profile: { full_name: null, phone: null }, sub: null, references: [], documents: [] });
    const next = subFlow.questionAfter(blank, id);
    // At the end of a step it goes back to the first gap, which here is the name.
    assert.equal(next?.id, SUB_QUESTIONS[i].step === SUB_QUESTIONS[i + 1].step ? order[i + 1] : 'name');
  }
  const far = SUB_QUESTIONS.map((q) => subFlow.progressAt(subAccount(), q.route)!).map(({ step, part }) => step + part);
  assert.deepEqual(far, [...far].sort((a, b) => a - b));
  assert.equal(new Set(far).size, far.length);
  assert.deepEqual(subFlow.progressAt(subAccount(), '/sub/person/camera'), subFlow.progressAt(subAccount(), '/sub/person/photos'));
});

test('changing sides asks for the name again, which is what saves the side', () => {
  assert.equal(subFlow.firstUnfinished(account())?.id, 'name');
  assert.equal(firstUnfinished(subAccount())?.id, 'name');
});

test('a ZIP code gives its state', () => {
  assert.equal(zipState('78701'), 'TX');
  assert.equal(zipState('88510'), 'TX');
  assert.equal(zipState('73301'), 'TX');
  assert.equal(zipState('73102'), 'OK');
  assert.equal(zipState('02139'), 'MA');
  assert.equal(zipState('00000'), null);
  assert.equal(zipState('7870'), null);
  assert.equal(checkSubZip('78701'), null);
  assert.match(checkSubZip('7870')!, /5 digits/);
  assert.match(checkSubZip('00000')!, /can't find/);
});

test('the app and the database agree on every ZIP code', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const folder = new URL('../../../supabase/migrations/', import.meta.url);
  const file = (await readdir(folder)).find((name) => name.endsWith('_sub_joins.sql'))!;
  const list = (text: string) => [...text.matchAll(/[([](\d+), (\d+), '([A-Z]{2})'[)\]]/g)].map((found) => found.slice(1).join(' '));
  const inDatabase = list(await readFile(new URL(file, folder), 'utf8'));
  const inApp = list(await readFile(new URL('../src/lib/zip-state.ts', import.meta.url), 'utf8'));
  assert.ok(inApp.length > 50);
  assert.deepEqual(inApp, inDatabase);
});

test('a week reads as one sentence', () => {
  const words = (mornings: Day[], afternoons: Day[]) => weekWords({ mornings, afternoons });
  const all: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
  assert.equal(words([], []), null);
  assert.equal(words(all, all), 'Free every weekday');
  assert.equal(words(all, []), 'Free every morning');
  assert.equal(words(['mon', 'thu', 'fri'], ['mon', 'thu']), 'Free Mon and Thu, plus Fri mornings');
  assert.equal(words(['fri'], ['tue']), 'Free Fri mornings and Tue afternoons');
  assert.equal(words(['mon', 'tue', 'wed'], ['mon', 'tue', 'wed']), 'Free Mon, Tue and Wed');
});

test('ages next to each other read as one range', () => {
  assert.equal(agesWords([]), null);
  assert.equal(agesWords(['6-7']), 'Ages 6 to 7');
  assert.equal(agesWords(['8-10', '3-5', '6-7']), 'Ages 3 to 10');
  assert.equal(agesWords(['3-5', '8-10', '15+']), 'Ages 3 to 5, 8 to 10, 15 and up');
  assert.equal(agesWords(['3-5', '6-7', '8-10', '11-14', '15+']), 'Ages 3 and up');
});

test('labels join into one line', () => {
  assert.equal(inLine(['Teacher', 'Tutor or coach']), 'Teacher, tutor or coach');
  assert.equal(inLine(['CPR', 'First aid']), 'CPR, first aid');
  assert.equal(inLine(['First aid', 'CPR']), 'First aid, CPR');
});

test('every part of the "Sent!" moment has finished before it lifts away', () => {
  const { leave, ...parts } = SENT;
  for (const [name, beat] of Object.entries(parts)) assert.equal(progress(leave[0], beat), 1, name);
});

test('tapping a day fills it, and tapping a full one clears it', () => {
  const half = toggleHalf({ mornings: ['wed'], afternoons: [] }, 'mornings', 'mon');
  assert.deepEqual(half, { mornings: ['mon', 'wed'], afternoons: [] });
  const full = toggleDay(half, 'mon');
  assert.deepEqual(full, { mornings: ['mon', 'wed'], afternoons: ['mon'] });
  assert.deepEqual(toggleDay(full, 'mon'), { mornings: ['wed'], afternoons: [] });
});

test('pay adds up, and the rate stays in range', () => {
  assert.equal(shiftPay(25, 3.5), '$87.50');
  assert.equal(shiftPay(26, 3.5), '$91');
  assert.equal(shiftPay(25, 8), '$200');
  assert.equal(clampRate(9), 10);
  assert.equal(clampRate(101), 100);
});

test('a reference is somebody else, and not the same person twice', () => {
  assert.equal(checkReferenceEmail('dana@example.com', 'sam@example.com', null), null);
  assert.match(checkReferenceEmail(' Sam@Example.com ', 'sam@example.com', null)!, /your own/);
  assert.match(checkReferenceEmail('DANA@example.com', 'sam@example.com', 'dana@example.com')!, /already added/);
  assert.match(checkReferenceEmail('', 'sam@example.com', null)!, /their email/);
});

test('a school hears early that it already invited someone', () => {
  assert.equal(checkKnownEmail('nora@example.com', 'kim@example.com', ['dana@example.com']), null);
  assert.match(checkKnownEmail(' Nora@Example.com ', 'kim@example.com', ['nora@example.com'])!, /already invited/);
  assert.match(checkKnownEmail('kim@example.com', 'kim@example.com', [])!, /your own/);
  assert.match(checkKnownEmail('nora', 'kim@example.com', ['nora'])!, /@/);
});

test('a no from a server function says why, and is not reported', async () => {
  // Expo's fetch gives an answer like this one. It is not an `instanceof Response`.
  const refused = await withAnswer({ context: { status: 400, json: async () => ({ hint: 'already_here' }) } });
  assert.match(explain(refused), /already on your bench/);
  assert.ok(isExpected(refused));
  const broken = await withAnswer({ context: { status: 500, json: () => Promise.reject(new SyntaxError('not JSON')) } });
  assert.equal(broken.status, 500);
  assert.match(explain(broken), /our side/);
  assert.ok(!isExpected(broken));
  const offline = await withAnswer({ name: 'FunctionsFetchError', context: new TypeError('Network request failed') });
  assert.match(explain(offline), /No connection/);
});

test('no training and some training clear each other', () => {
  assert.deepEqual(toggleTraining(['cpr', 'first_aid'], 'none'), ['none']);
  assert.deepEqual(toggleTraining(['none'], 'cpr'), ['cpr']);
  assert.deepEqual(toggleTraining(['none'], 'none'), []);
});

test('schools see a first name and one letter', () => {
  assert.equal(publicName('Sam Lee'), 'Sam L.');
  assert.equal(publicName(' Ana  de la cruz '), 'Ana C.');
  assert.equal(publicName('Sam'), 'Sam');
  assert.equal(publicName(null), '');
});
