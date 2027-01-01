import { describe, expect, it } from 'vitest';
import { goesRound, whyNotMerge, type ToPress } from './merging.ts';
import type { WaitsFor } from './waits.ts';

const now = (change: Partial<ToPress> = {}): ToPress => ({
  is: 'open',
  commit: 'a',
  account: 'made-up-person',
  isToConfirm: false,
  waits: 'your ok',
  ...change,
});
const press = { commit: 'a', round: false, account: 'made-up-person' };

describe('a pull request that the person pressed', () => {
  it('is merged when it waits for nothing but them', () => {
    expect(whyNotMerge(now(), press)).toBeUndefined();
    expect(goesRound(now())).toBe(false);
  });

  it.each<[string, Partial<ToPress>, string]>([
    ['is closed', { is: 'closed' }, 'closed'],
    ['was merged by somebody else', { is: 'merged' }, 'merged already'],
    ['has another commit', { commit: 'b' }, 'other commit'],
    ['is of a repository to confirm', { isToConfirm: true }, 'to confirm'],
    ['would be merged by another account', { account: 'somebody' }, 'another account'],
    ['was closed, and the account is another', { is: 'closed', account: 'somebody' }, 'closed'],
    [
      'waits for who can write, since the account is another',
      { account: 'somebody', waits: 'who can write' },
      'another account',
    ],
    // With more than one thing, the one that makes the others old.
    ['has another commit, which is red', { commit: 'b', waits: 'its state' }, 'other commit'],
  ])('is not when it %s', (_, change, why) => {
    expect(whyNotMerge(now(change), press)).toBe(why);
  });

  it.each<WaitsFor>([
    ...(['its state', 'its author', 'a change', 'another approval', 'an update'] as const),
    ...(['GitHub', 'an answer of GitHub', 'who can write', 'your approval'] as const),
  ])('is not when it waits for %s', (waits) => {
    expect(whyNotMerge(now({ waits }), press)).toBe(waits);
  });

  it('goes round an approval only when the person was told so', () => {
    const round = now({ waits: 'your ok, with no approval' });
    expect(whyNotMerge(round, press)).toBe('not told');
    expect(whyNotMerge(round, { ...press, round: true })).toBeUndefined();
    expect(goesRound(round)).toBe(true);
    // It was given meanwhile: nothing is left to go round.
    expect(whyNotMerge(now(), { ...press, round: true })).toBeUndefined();
    expect(goesRound(now())).toBe(false);
  });
});
