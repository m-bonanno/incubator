import { describe, expect, it } from 'vitest';
import { branchOf, isNamed, supposeNames } from './names.ts';

describe('how a repository calls its branches and its pull requests', () => {
  it.each([
    ['conventional', ['fix: round the total', 'feat(shop)!: sell', 'Made up']],
    ['free', ['fix: round the total', 'Made up', 'Fix: no']],
    ['free', ['fix: round the total', 'Made up']],
    ['free', []],
  ] as const)('is supposed %s from %j', (names, titles) => {
    expect(supposeNames(titles)).toBe(names);
  });

  it('takes any title, or only one with its type', () => {
    expect(isNamed('Round the total', 'free')).toBe(true);
    expect(isNamed('', 'free')).toBe(false);
    expect(isNamed('fix(shop): round the total', 'conventional')).toBe(true);
    for (const title of ['Round the total', 'Fix: round', 'fix:round', 'fix: ']) {
      expect(isNamed(title, 'conventional')).toBe(false);
    }
  });

  const run = '3f9a1c2b-0000-4000-8000-000000000000';
  it.each([
    ['conventional', 'fix(shop)!: round the total', 'fix/12-round-the-total-3f9a1c2b'],
    ['conventional', 'Round the total', '12-round-the-total-3f9a1c2b'],
    ['free', 'Round the total', '12-round-the-total-3f9a1c2b'],
    ['free', 'fix: round', '12-fix-round-3f9a1c2b'],
    ['free', 'Perché è così? ../../main', '12-perche-e-cosi-main-3f9a1c2b'],
    ['free', '日本語', '12-3f9a1c2b'],
    ['free', `${'word '.repeat(8)}longer-than-it-can-be`, `12-${'word-'.repeat(8)}3f9a1c2b`],
    ['free', 'w'.repeat(90), `12-${'w'.repeat(40)}-3f9a1c2b`],
  ] as const)('%s, calls the branch of “%s” %s', (names, title, branch) => {
    expect(branchOf({ names, title, number: 12, run })).toBe(branch);
  });
});
