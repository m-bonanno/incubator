import type { PrivateFound } from './private-data.ts';
import type { RepositoryState } from './state.ts';

/** What the program does on GitHub with a change that is ready, in this order. */
export const SEND_STEPS = ['branch', 'commit', 'pull'] as const;
export type SendStep = (typeof SEND_STEPS)[number];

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
  /** GitHub cannot be told how these are, or it has them otherwise than in the copy that came. */
  | {
      readonly why: 'cannot send';
      readonly of: 'mode' | 'rewritten';
      readonly files: readonly string[];
    }
  /** Something else is in the branch that is the program's own. */
  | { readonly why: 'not ours' }
  /** What was made already is not there any more. */
  | { readonly why: 'branch gone' }
  /** The issue is closed, or is not there. */
  | { readonly why: 'issue closed' }
  /** `gh` is signed in to this one, and not to the one that the person saw. */
  | { readonly why: 'other account'; readonly account: string }
  /** `said`: GitHub's own words. */
  | { readonly why: 'not taken'; readonly of: SendStep; readonly said?: string };

/** The pull request that was opened. */
export interface Opened {
  readonly number: number;
  readonly url: string;
}

/** Whether what was read of GitHub has it, open or merged: then it has a card of its own. */
export const isListed = ({ open, merged }: RepositoryState, number: number): boolean =>
  [...(open?.pulls.list ?? []), ...(merged ?? [])].some((one) => one.number === number);
