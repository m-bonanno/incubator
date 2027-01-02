import type { RepositoryState, RunState } from '@monster-oven/core';

/**
 * A work as its page showed it last, once the state has it no more: GitHub lists its pull request
 * from then on. Undefined when it is gone for another reason.
 */
export function sentOf(
  last: RunState,
  repositories: readonly RepositoryState[],
): RunState | undefined {
  if (last.now.is === 'opened') return last;
  if (last.now.is !== 'sending') return undefined;
  // A page that was hidden asks for the state so seldom that it can miss that one.
  const its = repositories.find(({ id }) => id === last.repository);
  const pull = [...(its?.open?.pulls.list ?? []), ...(its?.merged ?? [])].find(
    ({ number, title, mine, closes }) =>
      last.ofPull
        ? number === last.number
        : // An older one can be for the same issue.
          mine && title === last.pull?.title && closes?.includes(last.number),
  );
  return pull && { ...last, now: { is: 'opened', number: pull.number, url: pull.url } };
}
