import {
  comesOut,
  holdsBack,
  isSameIssue,
  makesOf,
  wayOf,
  type ComesOut,
  type IssueRef,
  type MergedPull,
  type MergeState,
  type RepositoryState,
} from '@monster-oven/core';

/** As people say it: the letter is of the tag. */
export const shortOf = (name: string): string => name.replace(/^v(?=\d)/, '');

const mergedOf = ({ merged = [] }: RepositoryState) => merged;

export function expectedOf(repository: RepositoryState, { title }: MergedPull): ComesOut {
  const { profile } = repository;
  return comesOut(profile.choices.release, {
    releaseFiles: profile.facts.releaseFiles,
    title: wayOf(profile) === 'squash' ? title : undefined,
    makes: makesOf(mergedOf(repository)),
  });
}

/** The merge that this pull request has to wait for. */
export const otherMerge = (merges: readonly MergeState[], own: IssueRef): MergeState | undefined =>
  merges.find((one) => !isSameIssue(one, own) && holdsBack(one, own.repository));

/** What its releases are called, when nothing says otherwise. */
export const makesBetas = (repository: RepositoryState): boolean =>
  makesOf(mergedOf(repository)) === 'beta';

/** The newer one whose release holds the change of one that was cancelled. */
export const replacedBy = (
  repository: RepositoryState,
  { at }: MergedPull,
): MergedPull | undefined =>
  mergedOf(repository).find(
    (one) => one.at > at && (one.release.is === 'at work' || one.release.is === 'failed'),
  );

const TELLS: ReadonlySet<MergedPull['release']['is']> = new Set(['out', 'at work', 'failed']);
const lastTold = (repository: RepositoryState) =>
  mergedOf(repository).find(({ release }) => TELLS.has(release.is));

export function lastFailed(repository: RepositoryState) {
  const last = lastTold(repository);
  return last?.release.is === 'failed' ? { ...last, release: last.release } : undefined;
}

/** From a merge to the version that its own release brought out. */
export function lastMinutes(repository: RepositoryState): number | undefined {
  for (const { at, release } of mergedOf(repository)) {
    if (release.is !== 'out' || !release.byItsRun || release.version.at === undefined) continue;
    return Math.max(1, Math.round((release.version.at - at) / 60_000));
  }
  return undefined;
}

/** What everybody has. */
export const forAllOf = ({ versions = {} }: RepositoryState): string | undefined =>
  versions.all ? shortOf(versions.all.name) : versions.allNotKnown && 'not known';

/** After this one that has not started is not waited for any more. */
const LATE_MS = 60 * 60_000;
export const isLate = ({ at }: MergedPull, now: number): boolean => now - at > LATE_MS;

const NEWS_MS = 12 * LATE_MS;
export const newsKey = ({ id }: RepositoryState, { release }: MergedPull): string =>
  release.is === 'out' ? `${String(id)} ${release.version.name}` : '';

/** What the first page tells at its top. A version only for a while, and until it was seen. */
export function newsOf(
  repository: RepositoryState,
  now: number,
  seen: ReadonlySet<string>,
): MergedPull | undefined {
  const last = lastTold(repository);
  if (last?.release.is !== 'out') return last;
  const { at = 0 } = last.release.version;
  return now - at < NEWS_MS && !seen.has(newsKey(repository, last)) ? last : undefined;
}
