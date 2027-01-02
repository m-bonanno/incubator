import type { PullState } from './checks.ts';
import type { Facts, Unhandled } from './profile.ts';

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
  /** With an approval missing: going round it would go round them too. */
  | 'other rules'
  | 'GitHub'
  | 'an answer of GitHub'
  | 'who can write';

export const isForYou = (waits: WaitsFor): boolean => FOR_YOU.some((one) => one === waits);

/** Those of GitHub that no merge can break. */
const OF_NO_MERGE: ReadonlySet<string> = new Set(['non_fast_forward', 'deletion', 'creation']);
const OF_APPROVALS: ReadonlySet<string | undefined> = new Set([
  ...['dismiss_stale_reviews_on_push', 'require_code_owner_review', 'require_last_push_approval'],
  ...['required_reviewers', 'dismissal_restriction'],
  'require_extra_approval_for_unattributed_changes',
]);

/** One that is not known is about more: GitHub goes round all of them together. */
function isOfMore({ source, rule, setting }: Unhandled): boolean {
  if (source === 'classic') return rule !== 'required_pull_request_reviews';
  return rule === 'pull_request' ? !OF_APPROVALS.has(setting) : !OF_NO_MERGE.has(rule);
}

/** What an open pull request waits for before it can be merged: the first thing that is missing. */
export function waitsFor(
  { draft, conflict, state, merge, review }: ToMerge,
  { account, unhandled }: Pick<Facts, 'account' | 'unhandled'>,
  /** Not there when GitHub does not tell it. */
  mayGoRound = account === 'administrator',
): WaitsFor {
  if (conflict !== 'no' || (state?.is !== 'green' && state?.is !== 'no required check')) {
    return 'its state';
  }
  if (draft) return 'its author';
  if (review === 'changes asked') return 'a change';
  if (account === 'none') return 'who can write';
  if (review === 'yours missing') return 'your approval';
  if (review === 'another missing') {
    if (!mayGoRound) return 'another approval';
    const isMore = !unhandled.whole || unhandled.list.some(isOfMore);
    return isMore ? 'other rules' : 'your ok, with no approval';
  }
  if (merge === 'behind') return 'an update';
  if (merge === 'blocked') return 'GitHub';
  return merge === 'not known yet' ? 'an answer of GitHub' : 'your ok';
}
