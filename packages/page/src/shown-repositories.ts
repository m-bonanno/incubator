import { isForYou, type OpenPull, type RepositoryState } from '@monster-oven/core';
import { lastFailed } from './releases.ts';

type Repositories = readonly RepositoryState[];

/** Undefined, or one that is gone, is all of them. */
export function shownOf(
  repositories: Repositories,
  chosen: number | undefined,
): { readonly all: boolean; readonly repositories: Repositories } {
  const one = repositories.filter(({ id }) => id === chosen);
  const shown = one.length === 0 ? repositories : one;
  return { all: shown.length > 1, repositories: shown };
}

const shortOf = (name: string) => name.slice(name.lastIndexOf('/') + 1);

export function namesOf(repositories: Repositories): ReadonlyMap<number, string> {
  const shorts = repositories.map(({ name }) => shortOf(name));
  const twice = (short: string) => shorts.indexOf(short) !== shorts.lastIndexOf(short);
  return new Map(
    repositories.map(({ id, name }) => [id, twice(shortOf(name)) ? name : shortOf(name)]),
  );
}

export const needsLook = ({ conflict, state }: OpenPull): boolean =>
  conflict === 'yes' || state?.is === 'red';

const LAST = ['waiting', 'unknown', 'no required check', 'green', undefined];
const placeOf = (pull: OpenPull) => (needsLook(pull) ? -1 : LAST.indexOf(pull.state?.is));

export const byAttention = <T>(list: readonly T[], pullOf: (one: T) => OpenPull): readonly T[] =>
  list.toSorted((a, b) => placeOf(pullOf(a)) - placeOf(pullOf(b)));

/** The first of each list, then the second of each. */
export function inTurn<T>(lists: readonly (readonly T[])[]): readonly T[] {
  const longest = Math.max(0, ...lists.map(({ length }) => length));
  return Array.from({ length: longest }, (_, at) =>
    lists.flatMap((list) => list.slice(at, at + 1)),
  ).flat();
}

/** But for those that were merged since: after a start the two lists can be of two moments. */
export const pullsOf = ({ open, merged = [] }: RepositoryState): readonly OpenPull[] =>
  (open?.pulls.list ?? []).filter(({ number }) => !merged.some((one) => one.number === number));

/** GitHub closes an issue about a second after the merge: a read can come between the two. */
const JUST_MERGED_MS = 120_000;

/** The issues whose card is that of their pull request: one that is open, or was just merged. */
export function withPull({ open, merged = [] }: RepositoryState): ReadonlySet<number> {
  if (!open) return new Set();
  const { issues, pulls, readAt } = open;
  const just = merged
    .filter(({ at }) => Math.abs(readAt - at) < JUST_MERGED_MS)
    .flatMap(({ closes = [] }) => closes)
    .filter((closed) => issues.list.some(({ number }) => number === closed));
  return new Set([...pulls.list.flatMap(({ closes = [] }) => closes), ...just]);
}

export interface Counts {
  /** Not there when nothing was read. */
  readonly issues?: number;
  readonly pulls?: number;
  readonly look?: number;
  /** Those that wait for the person. */
  readonly yours?: number;
  readonly readAt?: number;
  readonly notRead: readonly number[];
}

export function countsOf(repositories: Repositories): Counts {
  const read = repositories.flatMap(({ open }) => (open ? [open] : []));
  const notRead = repositories.filter(({ open }) => !open).map(({ id }) => id);
  if (read.length === 0) return { notRead };
  const sum = (of: (open: (typeof read)[number]) => number) =>
    read.reduce((all, open) => all + of(open), 0);
  return {
    issues: sum(({ issues }) => issues.total),
    pulls: sum(({ pulls }) => pulls.total),
    look:
      sum(({ pulls }) => pulls.list.filter(needsLook).length) +
      repositories.filter((one) => lastFailed(one)).length,
    yours: repositories.flatMap(pullsOf).filter(({ waits }) => isForYou(waits)).length,
    readAt: Math.min(...read.map(({ readAt }) => readAt)),
    notRead,
  };
}
