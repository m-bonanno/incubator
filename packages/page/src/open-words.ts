import type { Failure, IssueRef, OpenPull, PullState, RepositoryState } from '@monster-oven/core';
import type { Words } from './languages/english.ts';
import type { StationName } from './stations.ts';

const listed = (names: readonly string[] = []) => names.join(', ');
const sentences = (all: readonly string[]) => all.join('. ');

/** Its beginning alone, where there is no room for all of it. */
export const brief = (text: string, most: number): string =>
  text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;

/** What the eye meets first, and what is beside it. */
export interface PullWords {
  readonly label: string;
  readonly why?: string;
}

export function stateWords(say: Words['pull'], state: PullState): PullWords {
  const failed: Readonly<Partial<Record<string, string>>> = say.failed;
  switch (state.is) {
    case 'green':
      return {
        label: say.green,
        ...(state.skipped.length > 0 && { why: say.skipped(listed(state.skipped)) }),
      };
    case 'red':
      return {
        label: say.red(state.failed.length),
        why: listed(state.failed.map(({ name, word }) => `${name} (${failed[word] ?? word})`)),
      };
    case 'waiting': {
      const { running, notStarted } = state;
      const why = [
        ...(running.length > 0 ? [say.notFinished(listed(running))] : []),
        ...(notStarted.length > 0 ? [say.notStarted(listed(notStarted))] : []),
      ];
      return { label: running.length > 0 ? say.running : say.waiting, why: sentences(why) };
    }
    case 'no required check':
      return { label: say.noCheck };
    case 'unknown': {
      const names = listed(state.names);
      if (state.why === 'app not told') {
        return { label: say.unknown, why: say.appNotTold(names) };
      }
      if (state.why === 'not counted') {
        return { label: say.unknown, why: say.notCounted(names) };
      }
      const label = state.why === 'merge not ready' ? say.unknownYet : say.unknown;
      return { label, why: say.whyUnknown[state.why] };
    }
  }
}

/** The checks of a PR in conflict: none of these words may make it look ready. */
function checksWords(say: Words['pull'], state: PullState): string {
  const { label, why } = stateWords(say, state);
  switch (state.is) {
    case 'green':
      return sentences([say.checksPassed, ...(why === undefined ? [] : [why])]);
    case 'red':
      return say.checksRed(why ?? '');
    case 'waiting':
      return say.checksWaiting(why ?? '');
    case 'no required check':
      return label;
    case 'unknown':
      return say.checksUnknown(why ?? '');
  }
}

export function pullWords(
  { pull: say }: Words,
  { conflict, base, state, waits }: OpenPull,
): PullWords {
  const other = say.goesInto(base);
  if (conflict === 'yes') {
    const checks = state ? checksWords(say, state) : other;
    return { label: say.conflict, why: sentences([say.cannotMerge, checks]) };
  }
  const { label, why } = state ? stateWords(say, state) : { label: say.otherBranch, why: other };
  const said = state?.is === 'unknown' && state.why === 'merge not ready';
  const all = [
    ...(why === undefined ? [] : [why]),
    ...(waits === 'your ok' || waits === 'its state' ? [] : [say.waits[waits]]),
    ...(conflict === 'not known yet' && !said ? [say.conflictUnknown] : []),
  ];
  return all.length === 0 ? { label } : { label, why: sentences(all) };
}

export const readAt = ({ page }: Words, at: number): string =>
  new Date(at).toDateString() === new Date().toDateString() ? page.readToday(at) : page.readOn(at);

export const notReading = (words: Words, { kind, until }: Failure): string =>
  kind === 'limit' ? words.limitOver(until) : words.notReading[kind];

/** What a station does. The last one depends on the repository, when one is shown. */
export function doesWords(
  { does, releasesHere }: Words,
  name: StationName,
  repositories: readonly RepositoryState[],
): string {
  const [one, ...others] = repositories;
  return name === 'merged' && one && others.length === 0
    ? releasesHere[one.profile.choices.release.how]
    : does[name];
}

/** The open PRs that close it: somebody can be at work on it already. */
export function pullsThatClose(
  repositories: readonly RepositoryState[],
  { repository, number }: IssueRef,
): readonly number[] {
  const { open } = repositories.find(({ id }) => id === repository) ?? {};
  const pulls = open?.pulls.list ?? [];
  return pulls.filter(({ closes }) => closes?.includes(number)).map((pull) => pull.number);
}

export const closedByWords = ({ cards }: Words, pulls: readonly number[]): string | undefined =>
  pulls.length === 0
    ? undefined
    : cards.closedBy(pulls.length, pulls.map((number) => `PR ${String(number)}`).join(', '));
