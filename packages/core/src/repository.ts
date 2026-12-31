/** A repository as GitHub lists it, by the number that a rename does not change. */
export interface Listed {
  readonly id: number;
  readonly name: string;
  readonly isPrivate: boolean;
  readonly isArchived: boolean;
  readonly isEmpty: boolean;
  readonly hasIssues: boolean;
  readonly hasPullRequests: boolean;
  /** GitHub's own word. */
  readonly permission: string;
}

export type WhyNot =
  'added' | 'archived' | 'no issues' | 'no pull requests' | 'empty' | 'cannot write';

/** One line of the list to choose from. */
export interface Offered {
  readonly id: number;
  readonly name: string;
  readonly whyNot?: WhyNot;
}

export const canWrite = (permission: string): boolean =>
  ['ADMIN', 'MAINTAIN', 'WRITE'].includes(permission);

/** The first reason, if any, for which the repository cannot be chosen. */
export function whyNot(listed: Listed, added: ReadonlySet<number>): WhyNot | undefined {
  if (added.has(listed.id)) return 'added';
  if (listed.isArchived) return 'archived';
  if (!listed.hasIssues) return 'no issues';
  if (!listed.hasPullRequests) return 'no pull requests';
  if (listed.isEmpty) return 'empty';
  return canWrite(listed.permission) ? undefined : 'cannot write';
}
