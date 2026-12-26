import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildEmail } from '../src/lib/email-text.ts';
import { emailsOff } from '../src/lib/env.ts';
import { addressLines, howLong, isLate } from '../src/lib/format.ts';
import { draftMessage, missingChecks, REASONS } from '../src/lib/review.ts';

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
    decision: 'needs_more',
    school: 'Oak\r\nBcc: x@example.com <b>School</b>',
    owner: '<img src=x> Kim',
    message: '<script>alert(1)</script> & "more"',
  });
  assert.ok(!/[\r\n]/.test(mail.subject));
  assert.ok(!/<script|<img|<b>/.test(mail.html));
  assert.ok(mail.text.includes('<script>'), 'plain text stays as typed');
});

test('a decline says it once', () => {
  const mail = buildEmail({ decision: 'declined', school: 'Oak', owner: null, message: draftMessage('declined', ['old']) });
  assert.equal(mail.text.match(/could not approve/g)?.length, 1);
  assert.ok(mail.text.startsWith('Hi,'));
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
