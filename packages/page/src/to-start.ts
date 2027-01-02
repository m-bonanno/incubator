import {
  isSameIssue,
  type IssueRef,
  type Newest,
  type NextIssue,
  type OpenIssue,
  type RepositoryState,
  type State,
} from '@monster-oven/core';
import { waitingIn } from './next-order.ts';
import { withPull } from './shown-repositories.ts';

export type Issue = OpenIssue & IssueRef;
export type Order = Pick<State, 'next' | 'changedIssues' | 'unreadableNext' | 'runs'>;

/** The issues that nobody is at work on, of the repositories that are shown. */
export interface ToStart {
  /** All those that come next, of the others too: the order is one. */
  readonly next: readonly NextIssue[];
  /** Those of them that are shown. */
  readonly here: readonly NextIssue[];
  readonly changed: readonly NextIssue[];
  readonly triage: readonly { readonly id: number; readonly open: Newest<Issue> }[];
  /** How many in all. Not there when one of the repositories was not read. */
  readonly many?: number;
}

export function toStartOf(repositories: readonly RepositoryState[], order: Order): ToStart {
  const inWork = order.runs.filter(({ now }) => now.is !== 'stopped');
  const next = waitingIn(order.next, order.runs);
  const changed = waitingIn(order.changedIssues, order.runs);
  const ids = new Set(repositories.map(({ id }) => id));
  const here = next.filter(({ repository }) => ids.has(repository));
  const triage = repositories.flatMap((its) => {
    const { id, open } = its;
    const pulled = withPull(its);
    const changedHere = changed.filter(
      ({ repository, number }) => repository === id && !pulled.has(number),
    );
    if (!open && changedHere.length === 0) return [];
    const own = here.filter(({ repository }) => repository === id);
    const read = (open?.issues.list ?? []).map((issue): Issue => ({ ...issue, repository: id }));
    const others = waitingIn(read, order.runs)
      .filter((issue) => !pulled.has(issue.number))
      .filter((issue) => ![...own, ...changedHere].some((one) => isSameIssue(one, issue)));
    // GitHub gives the newest alone, and a changed one can be older.
    const list = [...changedHere, ...others];
    // The number of a pull request is not one of the issues.
    const worked = inWork.filter(({ repository, ofPull }) => repository === id && !ofPull);
    const taken = new Set([...pulled, ...[...own, ...worked].map(({ number }) => number)]);
    const total = Math.max((open?.issues.total ?? 0) - taken.size, list.length);
    return [{ id, open: { total, list } }];
  });
  const many = here.length + triage.reduce((all, { open }) => all + open.total, 0);
  return {
    ...{ next, here, changed, triage },
    ...(repositories.every(({ open }) => open) && { many }),
  };
}
