import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { SubTag } from '@/lib/on-shift';
import { answerKey, askSteps, daysLeft, endWords, isNews, reviewIsLate, reviewLine, standingOf, takenWords, wrongOptions, type MyReview, type ReviewAsk } from '@/lib/reviews';
import { mayOpen } from '@/lib/safety';

const HOUR = 60 * 60_000;
const NOW = Date.parse('2027-01-28T18:00:00Z');
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
const review = (more: Partial<MyReview> = {}): MyReview => ({ id: 'x', who: 'Little Oak School', day: '2027-01-25', shown_at: at(-48), stars: 2, tags: ['late', 'hard_time'], new: false, ask_by: at(12 * 24), ...more });
const ask = (more: Partial<ReviewAsk> = {}): ReviewAsk => ({ at: at(-1), decide_by: at(71), ...more });

test('only what a review says can be wrong in it', () => {
  const values = (tags?: SubTag[]) => wrongOptions(tags).map(({ value }) => value);
  assert.deepEqual(values(['late', 'hard_time']), ['late', 'mixed_up', 'other']);
  assert.deepEqual(values(['left_early', 'no_plan']), ['left_early', 'no_plan', 'mixed_up', 'other']);
  assert.deepEqual(values(undefined), ['mixed_up', 'other']);
  assert.deepEqual(values(['on_time', 'hard_time']), ['mixed_up', 'other'], 'an opinion is never offered');
});

test('where a review stands', () => {
  assert.equal(standingOf(review(), NOW), 'open');
  assert.equal(standingOf(review({ ask_by: at(0) }), NOW), 'quiet', 'the time is over while the page is open');
  assert.equal(standingOf(review({ ask_by: undefined }), NOW), 'quiet');
  assert.equal(standingOf(review({ ask_by: undefined, ask: ask() }), NOW), 'asked');
  for (const answer of ['removed', 'stays', 'gone'] as const) assert.equal(standingOf(review({ ask: ask({ answer, ended_at: at(0) }) }), NOW), answer);
  assert.equal(standingOf(review({ stars: undefined, tags: undefined, found: null }), NOW), 'removed', 'for the school that wrote it');
});

test('how long is left', () => {
  assert.equal(daysLeft(at(14 * 24), NOW), '14 days left');
  assert.equal(daysLeft(at(40), NOW), '2 days left');
  assert.equal(daysLeft(at(30), NOW), '1 day left');
  assert.equal(daysLeft(at(5), NOW), '5 hours left');
});

test('the line in the list', () => {
  assert.equal(reviewLine(review(), NOW), 'Came late · Hard time with kids');
  assert.equal(reviewLine(review({ tags: [] }), NOW), 'No comments');
  assert.match(reviewLine(review({ ask: ask() }), NOW), /^Our team looks, by /);
  assert.equal(reviewLine(review({ ask: ask({ decide_by: at(-1) }) }), NOW), 'Our team is still looking');
  assert.equal(reviewLine(review({ ask: ask({ answer: 'stays', why: 'right' }) }), NOW), 'We checked, and it stays');
});

test('a promise we did not keep is said', () => {
  assert.equal(reviewIsLate(review({ ask: ask() }), NOW), false);
  assert.equal(reviewIsLate(review({ ask: ask({ decide_by: at(-1) }) }), NOW), true);
  assert.match(askSteps(ask({ decide_by: at(-1) }), NOW)[1].line, /longer/);
  assert.match(askSteps(ask(), NOW)[1].line, /^By /);
});

test('the answer says why, and what the stars do', () => {
  const removed = review({ ask: ask({ answer: 'removed' }) });
  assert.equal(endWords(removed, { stars: 4.6, count: 4 }).next, 'Your stars are now 4.6.');
  assert.equal(endWords(removed, null).next, 'Your stars show again after 3 reviews.');
  for (const why of ['right', 'opinion', 'unclear'] as const) {
    const { title, line } = endWords(review({ ask: ask({ answer: 'stays', why }) }), null);
    assert.equal(title, 'This review stays');
    assert.doesNotMatch(line, /wrong|lie|sorry/i);
  }
  assert.match(endWords(review({ ask: ask({ answer: 'gone' }) }), null).line, /Little Oak School left Subloom/);
});

test('the school is never told that someone asked', () => {
  for (const found of [['late'], ['left_early'], ['mixed_up'], ['no_plan'], ['other'], null] as const) {
    const words = takenWords(review({ found: found && [...found] }));
    assert.match(words, /so we took it off\.$/);
    assert.doesNotMatch(words, /ask|complain|sub /i);
  }
});

test('an answer is news once', () => {
  const stays = review({ ask: ask({ answer: 'stays' }) });
  assert.equal(isNews(stays, [], NOW), true);
  assert.equal(isNews(stays, [answerKey(stays)], NOW), false);
  assert.equal(isNews(review({ ask: ask() }), [], NOW), false);
  assert.equal(isNews(review(), [], NOW), false);
});

test('reviews stay open to read during a pause', () => {
  const account = { profile: { role: 'sub' }, sub: { status: 'approved' }, pause: { ended_at: null } } as never;
  assert.equal(mayOpen(account, '/reviews'), true);
  assert.equal(mayOpen(account, '/reviews/0b0e2bac-8cc2-4549-b522-0c97ee870653/ask'), true);
  assert.equal(mayOpen(account, '/reviewsx'), false);
});
