import { describe, expect, it } from 'vitest';
import { whyNot, type Listed } from './repository.ts';

const fine: Listed = {
  id: 7,
  name: 'acme/made-up-shop',
  isPrivate: false,
  isArchived: false,
  isEmpty: false,
  hasIssues: true,
  hasPullRequests: true,
  permission: 'WRITE',
};

describe('a repository that cannot be chosen', () => {
  it.each(['ADMIN', 'MAINTAIN', 'WRITE'])(
    'is not one that the account can write to, as %s',
    (p) => {
      expect(whyNot({ ...fine, permission: p }, new Set())).toBeUndefined();
      expect(whyNot({ ...fine, permission: p }, new Set([8]))).toBeUndefined();
    },
  );

  it.each<[string, Partial<Listed>]>([
    ['archived', { isArchived: true }],
    ['no issues', { hasIssues: false }],
    ['no pull requests', { hasPullRequests: false }],
    ['empty', { isEmpty: true }],
    ['cannot write', { permission: 'READ' }],
    ['cannot write', { permission: 'TRIAGE' }],
    ['cannot write', { permission: 'MODERATE' }],
    ['cannot write', { permission: 'MADE_UP' }],
  ])('says why: %s, of %o', (why, change) => {
    expect(whyNot({ ...fine, ...change }, new Set())).toBe(why);
  });

  it('is one already added, known by its number', () => {
    expect(whyNot(fine, new Set([7]))).toBe('added');
  });

  it('gives one reason, the first', () => {
    const all: Listed = {
      ...fine,
      isArchived: true,
      hasIssues: false,
      hasPullRequests: false,
      isEmpty: true,
      permission: 'READ',
    };
    expect(whyNot(all, new Set([7]))).toBe('added');
    expect(whyNot(all, new Set())).toBe('archived');
    expect(whyNot({ ...all, isArchived: false }, new Set())).toBe('no issues');
    expect(whyNot({ ...all, isArchived: false, hasIssues: true }, new Set())).toBe(
      'no pull requests',
    );
  });
});
