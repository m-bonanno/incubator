import { describe, expect, it } from 'vitest';
import type { PullState } from './checks.ts';
import { isForYou, waitsFor, type ToMerge } from './waits.ts';

const pull = (change: Partial<ToMerge> = {}): ToMerge => ({
  draft: false,
  conflict: 'no',
  state: { is: 'green', skipped: [] },
  merge: 'allowed',
  ...change,
});

describe('what an open pull request waits for', () => {
  it('is the person alone when nothing else is missing', () => {
    expect(waitsFor(pull(), 'write')).toBe('your ok');
    expect(waitsFor(pull({ state: { is: 'no required check' } }), 'write')).toBe('your ok');
  });

  it.each<[string, PullState | undefined]>([
    ['red', { is: 'red', failed: [] }],
    ['waiting', { is: 'waiting', running: ['Tests'], notStarted: [] }],
    ['not known', { is: 'unknown', why: 'not read' }],
    ['of another branch', undefined],
  ])('is told by its state when that is %s', (_, state) => {
    expect(waitsFor(pull({ state }), 'administrator')).toBe('its state');
  });

  it('is told by its conflict, also when it is not known yet', () => {
    for (const conflict of ['yes', 'not known yet'] as const)
      expect(waitsFor(pull({ conflict }), 'write')).toBe('its state');
  });

  it.each<[string, Partial<ToMerge>, string]>([
    ['a draft', { draft: true }, 'its author'],
    ['one that somebody wants changed', { review: 'changes asked' }, 'a change'],
    ['one that is behind its base', { merge: 'behind' }, 'an update'],
    ['one that GitHub stops with no reason', { merge: 'blocked' }, 'GitHub'],
    ['one that GitHub is still looking at', { merge: 'not known yet' }, 'an answer of GitHub'],
  ])('is not the person for %s', (_, change, what) => {
    const waits = waitsFor(pull(change), 'administrator');
    expect(waits).toBe(what);
    expect(isForYou(waits)).toBe(false);
  });

  it('is an approval when that is missing, and who can give it', () => {
    const missing = (review: ToMerge['review'], account: 'administrator' | 'write') =>
      waitsFor(pull({ review, merge: 'blocked' }), account);
    expect(missing('yours missing', 'write')).toBe('your approval');
    expect(missing('another missing', 'write')).toBe('another approval');
    // When GitHub does not tell who can go past this rule, an administrator is who decides.
    expect(missing('another missing', 'administrator')).toBe('your ok, with no approval');
    const own = pull({ review: 'another missing', merge: 'blocked' });
    expect(waitsFor(own, 'administrator', false)).toBe('another approval');
    expect(waitsFor(own, 'write', true)).toBe('your ok, with no approval');
  });

  it('is nobody that can write, when the person cannot', () => {
    expect(waitsFor(pull(), 'none')).toBe('who can write');
  });

  it('is the person in three cases', () => {
    expect(
      (['your ok', 'your approval', 'your ok, with no approval'] as const).every(isForYou),
    ).toBe(true);
    expect(isForYou('another approval')).toBe(false);
    expect(isForYou('who can write')).toBe(false);
  });
});
