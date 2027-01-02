import type { PrivateFound } from './private-data.ts';
import type { RepositoryState } from './state.ts';

/** What the program does on GitHub with a change that is ready, in this order. */
export const SEND_STEPS = ['branch', 'commit', 'pull'] as const;
/** And with one whose pull request is open already: one commit more in its branch. */
export const UPDATE_STEPS = ['update'] as const;
export type SendStep = (typeof SEND_STEPS | typeof UPDATE_STEPS)[number];

/** What should perhaps not be read by others, in something that is about to be public. */
export interface PrivateIn {
  readonly where: 'title' | 'text' | 'branch' | 'file';
  /** Of a file: it can be in its name too. */
  readonly path?: string;
  readonly found: readonly PrivateFound[];
}

/** What else than its text would be public, and what the person is asked about first. */
export interface GoesOut {
  readonly branch: string;
  readonly found: readonly PrivateIn[];
  /** That `gh` was signed in to when GitHub was read last. Until then it is not known. */
  readonly account?: string;
}

/** What is on GitHub of a change that did not go out whole. */
export type Made = 'branch' | 'commit';

/** Why a change that is ready did not go out, or not whole. What was done is kept. */
export type SendTrouble =
  /**
   * GitHub cannot be told how these are, or it has them otherwise than in the copy that came. Or a
   * pull request has them, and Claude may not touch them or nobody can read what is in them.
   */
  | {
      readonly why: 'cannot send';
      readonly of: 'mode' | 'rewritten' | 'unfit';
      readonly files: readonly string[];
    }
  /** Something else is in the branch that is the program's own. */
  | { readonly why: 'not ours' }
  /** What was made already is not there any more. */
  | { readonly why: 'branch gone' }
  /** The issue is closed, or is not there. */
  | { readonly why: 'issue closed' }
  /** Somebody has put a commit in the branch of the pull request since it was copied. */
  | { readonly why: 'branch moved' }
  /** The pull request was merged, or closed. */
  | { readonly why: 'pull closed' }
  /** It goes together with its base as it is: there is nothing to do. */
  | { readonly why: 'no conflict' }
  /** `gh` is signed in to this one, and not to the one that the person saw. */
  | { readonly why: 'other account'; readonly account: string }
  /** `said`: GitHub's own words. */
  | { readonly why: 'not taken'; readonly of: SendStep; readonly said?: string };

/** The pull request that was opened. */
export interface Opened {
  readonly number: number;
  readonly url: string;
}

/** A file in which git could not put both sides: one has deleted it, for example. */
export interface Apart {
  readonly path: string;
  /** Whether it is there at the end. The program has seen it. */
  readonly stays: boolean;
}

/** A conflict, as Claude has solved it. */
export interface Solved {
  /** The files that the two had touched both. None when only the checks were not green. */
  readonly files: readonly string[];
  /** What it kept of each, in its words. */
  readonly words: string;
  /** Those of the files that no mark has shown to be solved. Not there when there is none. */
  readonly apart?: readonly Apart[];
  /** What the review that came after it put right, in its words: these are from before. */
  readonly fixed?: readonly string[];
}

/** What became of a pull request after the person had opened it. */
export interface Updated {
  /** In milliseconds. */
  readonly at: number;
  /** None when nothing was in conflict, and no Claude was asked. */
  readonly solved: readonly Solved[];
  /** What the review has left as it is, in its words. */
  readonly left: readonly string[];
}

/** Whether what was read of GitHub has it, open or merged: then it has a card of its own. */
export const isListed = ({ open, merged }: RepositoryState, number: number): boolean =>
  [...(open?.pulls.list ?? []), ...(merged ?? [])].some((one) => one.number === number);
