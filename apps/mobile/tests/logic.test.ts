import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account, School } from '@/lib/account';
import { moveAge } from '@/lib/ages';
import { explain, markCodeNotSent } from '@/lib/errors';
import { landing } from '@/lib/next-route';
import { flightAt, OPENINGS, progress } from '@/lib/opening';
import { firstUnfinished, isStepDone, progressAt, questionAfter, QUESTIONS, stepStart, type QuestionId } from '@/lib/questions';
import { cropBox } from '@/lib/crop-box';
import { checkCity, checkEmail, checkPhone, checkStreet, checkZip, formatPhone, formatZip, phoneDigits } from '@/lib/validate';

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

test('a server failure is never blamed on the internet', (t) => {
  t.mock.method(console, 'warn', () => {});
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
