import type { Failure } from './failure.ts';
import type { IssueRef } from './next.ts';
import type { Way } from './profile.ts';
import type { ComesOut } from './release.ts';
import type { Updated } from './sending.ts';
import type { OpenPull } from './state.ts';
import type { WaitsFor } from './waits.ts';

/** What the person said yes to. */
export interface Press {
  readonly commit: string;
  /** They were told that it goes round an approval that is missing. */
  readonly round: boolean;
  /** Who they were told that merges it: `gh` can be signed in as somebody else since. */
  readonly account: string;
}

/** A pull request as GitHub has it at the last moment before its merge. */
export interface ToPress {
  readonly is: 'open' | 'closed' | 'merged';
  /** The last one of its branch. */
  readonly commit: string;
  /** The name on GitHub of who is signed in to `gh`. */
  readonly account: string;
  readonly isToConfirm: boolean;
  readonly waits: WaitsFor;
}

type Yes = 'your ok' | 'your ok, with no approval';

export type WhyNotMerge =
  | 'merged already'
  | 'closed'
  | 'another account'
  | 'other commit'
  | 'to confirm'
  /** It goes round an approval, and the person was not told. */
  | 'not told'
  | Exclude<WaitsFor, Yes>;

const isYes = (waits: WaitsFor): waits is Yes =>
  waits === 'your ok' || waits === 'your ok, with no approval';

export const goesRound = ({ waits }: Pick<ToPress, 'waits'>): boolean =>
  waits === 'your ok, with no approval';

/** Undefined when it can be merged: what is not known for sure is a reason too. */
export function whyNotMerge(
  now: ToPress,
  { commit, round, account }: Press,
): WhyNotMerge | undefined {
  if (now.is !== 'open') return now.is === 'merged' ? 'merged already' : 'closed';
  if (now.account !== account) return 'another account';
  if (now.commit !== commit) return 'other commit';
  if (now.isToConfirm) return 'to confirm';
  if (!isYes(now.waits)) return now.waits;
  return goesRound(now) && !round ? 'not told' : undefined;
}

/** What there is to read of a pull request, beside what its card says. */
export interface PullToRead {
  /** As its author wrote it. */
  readonly body: string;
  /** How many files it changes. */
  readonly files: number;
  /** When its last commit was made, in milliseconds. */
  readonly changedAt: number;
  /** The issues of the same repository that it closes. */
  readonly closing: readonly { readonly number: number; readonly title: string }[];
}

/** What the person sees before they say yes, asked of GitHub at that moment. */
export interface PullLook {
  readonly pull: OpenPull & { readonly commit: string };
  readonly toRead: PullToRead;
  /** The names of the checks that count: those of GitHub, and those of the profile. */
  readonly required: readonly string[];
  readonly way?: Way;
  /** The name on GitHub of who would merge it. */
  readonly account: string;
  /** It goes round an approval that is missing. */
  readonly round: boolean;
  readonly comesOut: ComesOut;
  /** Not there when it can be merged. */
  readonly whyNot?: WhyNotMerge;
  /** When it was put on its base again after the person had read it. */
  readonly updated?: Updated;
}

export type MergeTrouble =
  | { readonly why: WhyNotMerge }
  /** GitHub said no, in its own words. */
  | { readonly why: 'refused'; readonly said?: string }
  | { readonly why: 'github'; readonly failure: Failure }
  /** The program was closed, or GitHub did not answer, and it is sure that it was not merged. */
  | { readonly why: 'cut' }
  | { readonly why: 'unexpected' };

/** A merge that the person asked for, until GitHub's list says the same. */
export type MergeState = IssueRef & { readonly commit: string } & (
    | {
        readonly is: 'merging';
        /** When the person pressed, in milliseconds. Not known after a restart. */
        readonly since?: number;
        /** GitHub does not say whether it is done. It is asked again. */
        readonly unanswered?: Failure;
      }
    | { readonly is: 'merged' }
    | { readonly is: 'not merged'; readonly trouble: MergeTrouble }
  );

/**
 * Whether it makes a merge in that repository wait: one goes at a time. One that GitHub tells
 * nothing of can stay so for ever, and holds back its own repository alone.
 */
export const holdsBack = (one: MergeState, repository: number): boolean =>
  one.is === 'merging' && (one.repository === repository || one.unanswered === undefined);
