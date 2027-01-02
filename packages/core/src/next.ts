/** An issue, by GitHub's number of its repository and its own. */
export interface IssueRef {
  readonly repository: number;
  readonly number: number;
}

/** A short one skips Preparation. */
export type Size = 'full' | 'short';

export interface OpenIssue {
  readonly number: number;
  readonly title: string;
  readonly url: string;
}

/** One of those that are open now. */
export interface ListedIssue extends OpenIssue {
  /** The person wrote it, so it can be done without a plan. */
  readonly mine?: true;
}

/** An issue that the person marked. */
export interface NextIssue extends OpenIssue, IssueRef {
  readonly size: Size;
}

/** An issue as GitHub has it now, for the person to read. */
export interface IssueToRead extends OpenIssue, IssueRef {
  /** What the person marks: the engine keeps the text that it told under this name. */
  readonly seen: string;
  readonly body: string;
  /** Written by the account that `gh` is signed in to. */
  readonly mine: boolean;
  /** Not there when the account was deleted. */
  readonly author?: string;
  /** The open pull requests that close it already. Not there when none does. */
  readonly closedBy?: readonly number[];
}

export const isSameIssue = (one: IssueRef, other: IssueRef): boolean =>
  one.repository === other.repository && one.number === other.number;

/** What somebody else wrote is never short: anybody can write an issue. */
export const sizeOf = (chosen: Size, mine: boolean): Size => (mine ? chosen : 'full');

/**
 * The list with `one` right after another, or first. Undefined when that other is not there: the
 * list is no longer the one that the person saw.
 */
export function placed<T extends IssueRef>(
  list: readonly T[],
  one: T,
  after: IssueRef | null,
): readonly T[] | undefined {
  const others = list.filter((other) => !isSameIssue(other, one));
  const at = after === null ? 0 : others.findIndex((other) => isSameIssue(other, after)) + 1;
  return after !== null && at === 0 ? undefined : others.toSpliced(at, 0, one);
}
