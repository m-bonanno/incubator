import { describe, expect, it } from 'vitest';
import { added, AT, issue, open, pull } from './fixtures/open.ts';
import {
  byAttention,
  countsOf,
  inTurn,
  namesOf,
  needsLook,
  shownOf,
} from './shown-repositories.ts';

const shop = added(1, 'acme/shop');
const site = added(2, 'acme/site');

describe('which repositories are shown', () => {
  it('is the chosen one, or all together', () => {
    expect(shownOf([shop, site], 2)).toEqual({ all: false, repositories: [site] });
    expect(shownOf([shop, site], undefined)).toEqual({ all: true, repositories: [shop, site] });
  });

  it('is the only one when there is one, and all when the chosen one is gone', () => {
    expect(shownOf([shop], undefined)).toEqual({ all: false, repositories: [shop] });
    expect(shownOf([shop, site], 3).all).toBe(true);
  });
});

describe('the name of a repository', () => {
  it('is short, and whole only when two would look the same', () => {
    const names = namesOf([shop, site, added(3, 'other/site')]);
    expect([...names]).toEqual([
      [1, 'shop'],
      [2, 'acme/site'],
      [3, 'other/site'],
    ]);
  });
});

describe('the pull requests', () => {
  const red = { state: { is: 'red', failed: [] } } as const;
  const waiting = { state: { is: 'waiting', running: [], notStarted: [] } } as const;

  it('need a look when red or in conflict, even with green checks', () => {
    expect(needsLook(pull(1, { conflict: 'yes' }))).toBe(true);
    expect(needsLook(pull(1, red))).toBe(true);
    for (const change of [
      {},
      waiting,
      { state: undefined },
      { conflict: 'not known yet' },
    ] as const)
      expect(needsLook(pull(1, change))).toBe(false);
  });

  it('come with what needs a look first and green last, the newest before', () => {
    const all = [
      pull(9),
      pull(8, { base: 'next', state: undefined }),
      pull(7, waiting),
      pull(6, red),
      pull(5, { state: { is: 'no required check' } }),
      pull(4, { conflict: 'yes' }),
      pull(3, { state: { is: 'unknown', why: 'not read' } }),
      pull(2),
    ];
    const numbers = byAttention(all, (one) => one).map(({ number }) => number);
    expect(numbers).toEqual([6, 4, 7, 3, 5, 9, 2, 8]);
  });
});

describe('the cards of several repositories', () => {
  it('take turns, so that the first repository does not hide the others', () => {
    expect(inTurn([['a1', 'a2', 'a3'], [], ['c1']])).toEqual(['a1', 'c1', 'a2', 'a3']);
  });
});

describe('how many are open', () => {
  it('sums what was read, with the oldest time, and names what was not', () => {
    const one = added(1, 'acme/shop', {
      open: open([issue(1, 'A')], [pull(2, { conflict: 'yes' }), pull(3)], {
        issues: { total: 118, list: [issue(1, 'A')] },
      }),
    });
    const two = added(2, 'acme/site', { open: open([issue(4, 'B')], [], { readAt: AT - 1 }) });
    expect(countsOf([one, two, added(3, 'acme/new')])).toEqual({
      issues: 119,
      pulls: 2,
      look: 1,
      yours: 1,
      readAt: AT - 1,
      notRead: [3],
    });
  });

  it('has no number when nothing was read', () => {
    expect(countsOf([shop])).toEqual({ notRead: [1] });
  });
});
