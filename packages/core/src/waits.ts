import type { PullState } from './checks.ts';
import type { Facts } from './profile.ts';

/** What GitHub tells of a pull request, beside its checks, that can stop its merge. */
export interface ToMerge {
  readonly draft: boolean;
  readonly conflict: 'yes' | 'no' | 'not known yet';
  /** Not there for another branch than the base of the profile. */
  readonly state?: PullState | undefined;
  readonly merge: 'allowed' | 'behind' | 'blocked' | 'not known yet';
  /** Not there when none is missing. The person cannot approve their own, nor the same one twice. */
  readonly review?: 'yours missing' | 'another missing' | 'changes asked' | undefined;
}

const FOR_YOU = ['your ok', 'your approval', 'your ok, with no approval'] as const;

export type WaitsFor =
  | (typeof FOR_YOU)[number]
  /** Its state or its conflict already say for what. */
  | 'its state'
  | 'its author'
  | 'a change'
  | 'another approval'
  | 'an update'
  | 'GitHub'
  | 'an answer of GitHub'
  | 'who can write';

export const isForYou = (waits: WaitsFor): boolean => FOR_YOU.some((one) => one === waits);

/** What an open pull request waits for before it can be merged: the first thing that is missing. */
export function waitsFor(
  { draft, conflict, state, merge, review }: ToMerge,
  account: Facts['account'],
): WaitsFor {
  if (conflict !== 'no' || (state?.is !== 'green' && state?.is !== 'no required check')) {
    return 'its state';
  }
  if (draft) return 'its author';
  if (review === 'changes asked') return 'a change';
  if (account === 'none') return 'who can write';
  if (review === 'yours missing') return 'your approval';
  if (review === 'another missing') {
    // GitHub does not tell who can go past this rule: an administrator is the one who decides.
    return account === 'administrator' ? 'your ok, with no approval' : 'another approval';
  }
  if (merge === 'behind') return 'an update';
  if (merge === 'blocked') return 'GitHub';
  return merge === 'not known yet' ? 'an answer of GitHub' : 'your ok';
}
