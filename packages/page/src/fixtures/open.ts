import {
  waitsFor,
  type MergedPull,
  type NextIssue,
  type Open,
  type OpenIssue,
  type OpenPull,
  type ReleaseState,
  type RepositoryState,
  type State,
  type ToMerge,
} from '@monster-oven/core';
import { facts } from '../../../core/src/fixtures/facts.ts';

/** At 14:32 of the computer's own time. */
export const AT = new Date(2026, 11, 31, 14, 32).getTime();

/** All is well, and there is nothing to show. */
export const NOTHING: State = {
  repositories: [],
  journal: 'usable',
  ideas: [],
  runs: [],
  merges: [],
  toSolve: [],
  environment: 'ready',
  next: [],
  changedIssues: [],
};

/** One that the person wrote. */
export const issue = (number: number, title: string): OpenIssue & { readonly mine: true } => ({
  ...{ number, title, mine: true },
  url: `https://github.com/acme/shop/issues/${String(number)}`,
});

/** One that waits, of the first repository. */
export const marked = (number: number, change: Partial<NextIssue> = {}): NextIssue => ({
  ...issue(number, `Title ${String(number)}`),
  ...{ repository: 1, size: 'full', ...change },
});

/** With `undefined`, a point that GitHub does not tell is not there. */
type Change = { readonly [K in keyof OpenPull]?: OpenPull[K] | undefined };

export const pull = (number: number, change: Change = {}): OpenPull => {
  const all = {
    number,
    title: `Change ${String(number)}`,
    url: `https://github.com/acme/shop/pull/${String(number)}`,
    author: 'made-up-person',
    draft: false,
    conflict: 'no',
    base: 'main',
    state: { is: 'green', skipped: [] },
    ...change,
  };
  const waits = waitsFor({ ...all, merge: 'allowed' } as ToMerge, facts({ account: 'write' }));
  return Object.fromEntries(
    Object.entries({ waits, ...all }).filter(([, value]) => value !== undefined),
  ) as unknown as OpenPull;
};

export function open(
  issues: readonly OpenIssue[] = [],
  pulls: readonly OpenPull[] = [],
  change: Partial<Open> = {},
): Open {
  return {
    readAt: AT,
    issues: { total: issues.length, list: issues },
    pulls: { total: pulls.length, list: pulls },
    ...change,
  };
}

export const added = (
  id: number,
  name: string,
  change: Partial<RepositoryState> = {},
): RepositoryState => ({
  id,
  name,
  profile: {
    facts: facts(),
    choices: { base: 'main', way: 'squash', checks: [], release: { how: 'never' } },
  },
  ...change,
});

/** Merged at the same moment, unless it is said otherwise. */
export const merged = (
  number: number,
  release: ReleaseState,
  change: Partial<MergedPull> = {},
): MergedPull => ({
  ...{ number, title: `Change ${String(number)}`, at: AT, release, author: 'made-up-person' },
  url: `https://github.com/acme/shop/pull/${String(number)}`,
  ...change,
});
