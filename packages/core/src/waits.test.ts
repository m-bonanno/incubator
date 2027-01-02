import { describe, expect, it } from 'vitest';
import type { PullState } from './checks.ts';
import { facts } from './fixtures/facts.ts';
import type { Facts, Unhandled } from './profile.ts';
import { isForYou, waitsFor, type ToMerge } from './waits.ts';

const pull = (change: Partial<ToMerge> = {}): ToMerge => ({
  draft: false,
  conflict: 'no',
  state: { is: 'green', skipped: [] },
  merge: 'allowed',
  ...change,
});

const of = (account: Facts['account'], unhandled: readonly Unhandled[] = [], whole = true) =>
  facts({ account, unhandled: { list: unhandled, whole } });

describe('what an open pull request waits for', () => {
  it('is the person alone when nothing else is missing', () => {
    expect(waitsFor(pull(), of('write'))).toBe('your ok');
    expect(waitsFor(pull({ state: { is: 'no required check' } }), of('write'))).toBe('your ok');
  });

  it.each<[string, PullState | undefined]>([
    ['red', { is: 'red', failed: [] }],
    ['waiting', { is: 'waiting', running: ['Tests'], notStarted: [] }],
    ['not known', { is: 'unknown', why: 'not read' }],
    ['of another branch', undefined],
  ])('is told by its state when that is %s', (_, state) => {
    expect(waitsFor(pull({ state }), of('administrator'))).toBe('its state');
  });

  it('is told by its conflict, also when it is not known yet', () => {
    for (const conflict of ['yes', 'not known yet'] as const)
      expect(waitsFor(pull({ conflict }), of('write'))).toBe('its state');
  });

  it.each<[string, Partial<ToMerge>, string]>([
    ['a draft', { draft: true }, 'its author'],
    ['one that somebody wants changed', { review: 'changes asked' }, 'a change'],
    ['one that is behind its base', { merge: 'behind' }, 'an update'],
    ['one that GitHub stops with no reason', { merge: 'blocked' }, 'GitHub'],
    ['one that GitHub is still looking at', { merge: 'not known yet' }, 'an answer of GitHub'],
  ])('is not the person for %s', (_, change, what) => {
    const waits = waitsFor(pull(change), of('administrator'));
    expect(waits).toBe(what);
    expect(isForYou(waits)).toBe(false);
  });

  it('is an approval when that is missing, and who can give it', () => {
    const missing = (review: ToMerge['review'], account: 'administrator' | 'write') =>
      waitsFor(pull({ review, merge: 'blocked' }), of(account));
    expect(missing('yours missing', 'write')).toBe('your approval');
    expect(missing('another missing', 'write')).toBe('another approval');
    // When GitHub does not tell who can go past this rule, an administrator is who decides.
    expect(missing('another missing', 'administrator')).toBe('your ok, with no approval');
    const own = pull({ review: 'another missing', merge: 'blocked' });
    expect(waitsFor(own, of('administrator'), false)).toBe('another approval');
    expect(waitsFor(own, of('write'), true)).toBe('your ok, with no approval');
  });

  it.each<[string, Unhandled, boolean]>([
    [
      'about approvals',
      { source: 'ruleset', rule: 'pull_request', setting: 'required_reviewers' },
      false,
    ],
    [
      'about approvals',
      {
        source: 'classic',
        rule: 'required_pull_request_reviews',
        setting: 'dismiss_stale_reviews',
      },
      false,
    ],
    ['about no merge', { source: 'ruleset', rule: 'non_fast_forward' }, false],
    [
      'about more',
      { source: 'ruleset', rule: 'pull_request', setting: 'required_review_thread_resolution' },
      true,
    ],
    ['about more', { source: 'ruleset', rule: 'pull_request', setting: 'made_up_and_new' }, true],
    ['about more', { source: 'ruleset', rule: 'required_signatures' }, true],
    ['about more', { source: 'classic', rule: 'required_conversation_resolution' }, true],
  ])('is not the person when an approval is missing beside a rule %s: %o', (_, rule, isMore) => {
    const own = pull({ review: 'another missing', merge: 'blocked' });
    const waits = waitsFor(own, of('administrator', [rule]), true);
    expect(waits).toBe(isMore ? 'other rules' : 'your ok, with no approval');
    expect(isForYou(waits)).toBe(!isMore);
    // GitHub itself looks at that rule when nothing is gone round.
    expect(waitsFor(pull(), of('administrator', [rule]), true)).toBe('your ok');
  });

  it('is not the person when an approval is missing and GitHub does not tell all its rules', () => {
    const own = pull({ review: 'another missing', merge: 'blocked' });
    expect(waitsFor(own, of('write', [], false), true)).toBe('other rules');
  });

  it('is nobody that can write, when the person cannot', () => {
    expect(waitsFor(pull(), of('none'))).toBe('who can write');
  });

  it('is the person in three cases', () => {
    expect(
      (['your ok', 'your approval', 'your ok, with no approval'] as const).every(isForYou),
    ).toBe(true);
    expect(isForYou('another approval')).toBe(false);
    expect(isForYou('who can write')).toBe(false);
  });
});
