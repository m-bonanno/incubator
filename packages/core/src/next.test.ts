import { describe, expect, it } from 'vitest';
import { isSameIssue, placed, sizeOf, type IssueRef } from './next.ts';

const ref = (number: number, repository = 1): IssueRef => ({ repository, number });
const numbers = (list: readonly IssueRef[] | undefined) => list?.map(({ number }) => number);
const LIST = [ref(1), ref(2), ref(3)];

describe('the order of what comes next', () => {
  it.each<[string, IssueRef, IssueRef | null, number[]]>([
    ['a new one first', ref(9), null, [9, 1, 2, 3]],
    ['a new one after another', ref(9), ref(2), [1, 2, 9, 3]],
    ['a new one last', ref(9), ref(3), [1, 2, 3, 9]],
    ['one that is there, up', ref(3), ref(1), [1, 3, 2]],
    ['one that is there, down', ref(1), ref(3), [2, 3, 1]],
    ['one that is there, first', ref(2), null, [2, 1, 3]],
    ['one where it was', ref(2), ref(1), [1, 2, 3]],
  ])('puts %s', (_, one, after, order) => {
    expect(numbers(placed(LIST, one, after))).toEqual(order);
  });

  it('has no place after one that is not there, nor after itself', () => {
    expect(placed(LIST, ref(9), ref(7))).toBeUndefined();
    expect(placed(LIST, ref(2), ref(2))).toBeUndefined();
  });

  it('takes the new one in place of the old one', () => {
    const list = [{ ...ref(1), size: 'full' }];
    expect(placed(list, { ...ref(1), size: 'short' }, null)).toEqual([
      { ...ref(1), size: 'short' },
    ]);
  });

  it('does not take the same number of two repositories for one issue', () => {
    expect(isSameIssue(ref(1, 1), ref(1, 2))).toBe(false);
    expect(placed(LIST, ref(1, 2), ref(1))).toEqual([ref(1), ref(1, 2), ref(2), ref(3)]);
  });
});

describe('the size', () => {
  it('is the one that was chosen, and always full for an issue of somebody else', () => {
    expect(sizeOf('short', true)).toBe('short');
    expect(sizeOf('full', true)).toBe('full');
    expect(sizeOf('short', false)).toBe('full');
  });
});
