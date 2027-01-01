import assert from 'node:assert/strict';
import { test } from 'node:test';

import { backInSteps, checkNew, checkOld, isLate, isOpen, isProven, isStarted, NOTHING, oldOf, standingLine, standingWords, stepsLeft, type BackIn, type Standing } from '@/lib/back-in';
import { explain, isExpected } from '@/lib/errors';
import { mayOpen } from '@/lib/safety';

const NOW = Date.parse('2027-01-28T18:00:00Z');
const at = (hours: number) => new Date(NOW + hours * 60 * 60 * 1000).toISOString();
const standing = (more: Partial<Standing> = {}): Standing => ({ state: 'waiting', new_email: 'kim@new.test', sent_at: at(-1), decide_by: at(23), unreached_at: null, decided_at: null, change_at: null, ...more });
const filled: BackIn = { ...NOTHING, oldEmail: 'kim@old.test', newEmail: 'Kim@new.test ', proven: 'kim@new.test', photos: { id_front: { file: 'a', sent: true }, selfie: { file: 'b', sent: false } } };

test('it goes on at the first thing that is missing', () => {
  assert.equal(stepsLeft(NOTHING)[0], '/back-in/old');
  assert.equal(stepsLeft({ ...NOTHING, oldEmail: 'kim@old.test' })[0], '/back-in/new');
  assert.equal(stepsLeft({ ...filled, proven: null })[0], '/back-in/new');
  assert.equal(stepsLeft({ ...filled, newEmail: 'other@new.test' })[0], '/back-in/new');
  assert.equal(stepsLeft({ ...filled, photos: {} })[0], '/back-in/id');
  assert.equal(stepsLeft({ ...filled, photos: { id_front: { file: 'a', sent: false } } })[0], '/back-in/selfie');
  assert.deepEqual(stepsLeft(filled), ['/back-in/send']);
  assert.equal(isProven(filled), true);
  assert.equal(isStarted(NOTHING), false);
  assert.equal(isStarted(filled), true);
});

test('an old email, or a phone number when it is forgotten', () => {
  assert.equal(checkOld({ forgot: false, oldEmail: 'kim@old.test', oldPhone: '' }), null);
  assert.ok(checkOld({ forgot: true, oldEmail: 'kim@old.test', oldPhone: '555' }));
  assert.ok(checkNew({ forgot: false, oldEmail: 'kim@old.test', newEmail: 'KIM@old.test' }));
  assert.equal(checkNew({ forgot: true, oldEmail: 'kim@old.test', newEmail: 'kim@old.test' }), null);
  assert.deepEqual(oldOf({ ...filled, oldEmail: ' Kim@Old.test ' }), { old_email: 'kim@old.test' });
  assert.deepEqual(oldOf({ ...filled, forgot: true, oldPhone: '(555) 010-0142' }), { old_phone: '5550100142' });
});

test('every state says who does what, and by when', () => {
  assert.match(backInSteps(standing(), NOW)[1].line, /^By /);
  assert.equal(backInSteps(standing(), NOW)[1].state, 'now');
  assert.equal(isLate(standing({ decide_by: at(-1) }), NOW), true);
  assert.match(backInSteps(standing({ decide_by: at(-1) }), NOW)[1].line, /Later than we said/);
  assert.match(standingLine(standing({ decide_by: at(-1) }), NOW), /Later than we said/);
  assert.match(standingWords(standing({ state: 'soon', change_at: at(5) }), NOW).line, /works from/);
  assert.match(standingWords(standing({ state: 'soon', change_at: at(-1) }), NOW).line, /in a moment/);
  assert.equal(isLate(standing({ state: 'soon', decide_by: at(-1) }), NOW), false);
  assert.match(standingWords(standing({ state: 'unreached' }), NOW).line, /kim@new\.test/);
  assert.deepEqual(['waiting', 'unreached', 'soon', 'done', 'no'].map((state) => isOpen(standing({ state: state as Standing['state'] }))), [true, true, true, false, false]);
});

test('a no never says if there is an account', () => {
  const { title, line } = standingWords(standing({ state: 'no' }), NOW);
  assert.doesNotMatch(`${title} ${line}`, /no account|not found|does not exist|exists/i);
});

test('someone who is paused can still get here, and each refusal has words', () => {
  const held = { profile: { id: 'p', role: 'sub' }, school: null, sub: { status: 'approved' }, pause: { ended_at: null } } as never;
  assert.equal(mayOpen(held, '/back-in/old'), true);
  assert.equal(mayOpen(held, '/settings/email'), true);
  const vague = explain({});
  for (const hint of ['back_in_off', 'back_in_gone', 'bad_email', 'same_email', 'code_too_soon', 'too_many_codes', 'too_many_photos', 'too_many_asks', 'change_waiting', 'swap_again', 'team_email', 'delete_later', 'frozen']) {
    assert.notEqual(explain({ hint }), vague, hint);
    assert.equal(isExpected({ hint }), true, hint);
  }
  assert.match(explain({ code: 'user_banned' }), /closed for now/);
});
