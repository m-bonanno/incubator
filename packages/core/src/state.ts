import type { Change } from './changes.ts';
import type { PullState } from './checks.ts';
import type { Failure } from './failure.ts';
import type { IdeaState, NewIdea } from './idea.ts';
import type { JournalState } from './journal.ts';
import type { MergeState } from './merging.ts';
import type { Names } from './names.ts';
import type { IssueRef, ListedIssue, NextIssue, OpenIssue } from './next.ts';
import type { Choices, Facts, Profile, Release } from './profile.ts';
import type { ReleaseState, Version } from './release.ts';
import type { RunState, WhyNotStart } from './run.ts';
import type { Closed } from './session.ts';
import type { CutTrial, Trial } from './trial.ts';
import type { WaitsFor } from './waits.ts';

export interface OpenPull extends OpenIssue {
  /** Not there when the account was deleted. */
  readonly author?: string;
  /** Of the account that is signed in to `gh`. */
  readonly mine?: true;
  /** The last one of its branch. Not there when GitHub did not give it. */
  readonly commit?: string;
  readonly draft: boolean;
  readonly conflict: 'yes' | 'no' | 'not known yet';
  readonly base: string;
  /** Only for the base branch of the profile: of another one the rules are not known. */
  readonly state?: PullState;
  readonly waits: WaitsFor;
  /** The open issues of the same repository that are closed when it is merged. */
  readonly closes?: readonly number[];
}

/** The newest first. `total` is GitHub's own count: the list can hold fewer. */
export interface Newest<T> {
  readonly total: number;
  readonly list: readonly T[];
}

/** What is open in a repository, as it was at `readAt`, in milliseconds. */
export interface Open {
  readonly readAt: number;
  /** That `gh` was signed in to then. */
  readonly account?: string;
  readonly issues: Newest<ListedIssue>;
  readonly pulls: Newest<OpenPull>;
}

/** One that was merged into the base branch of the profile. */
export interface MergedPull extends OpenIssue, Pick<OpenPull, 'author' | 'mine'> {
  /** When, in milliseconds. */
  readonly at: number;
  /** The issues of the same repository that it closes. */
  readonly closes?: readonly number[];
  readonly release: ReleaseState;
}

/** The last that came out. A beta only when it is newer than the one for everybody. */
export interface LastVersions {
  readonly all?: Version;
  readonly beta?: Version;
  /** None for everybody is among the newest, and older ones were not read. */
  readonly allNotKnown?: true;
}

export interface RepositoryState {
  readonly id: number;
  readonly name: string;
  readonly profile: Profile;
  /** The repository's own checks that the person confirmed. Not there until they did. */
  readonly ownChecks?: readonly string[];
  /** How GitHub is not as it was confirmed. Not there when it is: see `isToConfirm`. */
  readonly changes?: readonly Change[];
  /** The rules could not be read again: they can have changed. */
  readonly rulesNotRead?: true;
  /** Not there until it was read once. */
  readonly open?: Open;
  /** The last ones that were merged, the newest first. Not there until they were read once. */
  readonly merged?: readonly MergedPull[];
  /** Not there until they were read. */
  readonly versions?: LastVersions;
  /** Why the last read of this repository failed. What was read before stays. */
  readonly failure?: Failure;
}

/** What the page shows. */
export interface State {
  readonly repositories: readonly RepositoryState[];
  /** The path of the file of the profiles, when it cannot be read: then nothing is known of them. */
  readonly unreadable?: string;
  /** Why no repository can be read now. */
  readonly failure?: Failure;
  /** Little is left of GitHub's hourly limit: nothing is read until then, in milliseconds. */
  readonly restsUntil?: number;
  /** All that the page is told of the journal. */
  readonly journal: JournalState;
  readonly ideas: readonly IdeaState[];
  /** The folder of the ideas, when one of them cannot be read. */
  readonly unreadableIdeas?: string;
  readonly newIdea?: NewIdea;
  /** What the person marked, in their order, which is one for all the repositories. */
  readonly next: readonly NextIssue[];
  /** Those that left it because their text is no longer the one that was read. */
  readonly changedIssues: readonly NextIssue[];
  /** The path of the file of both, when it cannot be read: then nothing is known of them. */
  readonly unreadableNext?: string;
  /** Whether Claude can be asked, and if not what is missing. */
  readonly environment: Closed;
  /** The last one that was begun since the program started. */
  readonly trial?: Trial;
  /** The one that ran when the program ended, until another begins. */
  readonly cutTrial?: CutTrial;
  /** The issues that Claude does, from their start until the person throws them away. */
  readonly runs: readonly RunState[];
  /** The path of their file, when it cannot be read. */
  readonly unreadableRun?: string;
  /** The pull requests in conflict that this program has opened, and that are not at work. */
  readonly toSolve: readonly IssueRef[];
  /** What the person asked to merge, until the list of GitHub says the same. */
  readonly merges: readonly MergeState[];
}

/** What GitHub says of a repository now, to be confirmed as it was seen. */
export interface Looked {
  /** What the person confirms: the engine keeps the facts that it told under this name. */
  readonly seen: string;
  readonly id: number;
  readonly name: string;
  readonly facts: Facts;
  /** The base that was asked for has a new name, and the facts are those of the new one. */
  readonly renamed?: { readonly from: string; readonly to: string };
  readonly supposed: {
    readonly base: string;
    readonly release?: Release;
    readonly names: Names;
  };
  /** The names of the checks that the person can add. */
  readonly offered: readonly string[];
  /** The names of the Apps that were seen, by their number. */
  readonly apps: Readonly<Record<number, string>>;
  readonly branches: readonly string[];
  /** For a repository that was added already. */
  readonly choices?: Choices;
  /** And for the base that was confirmed: how it changed, if it did. */
  readonly changes?: readonly Change[];
}

/** Why the engine did not do what it was asked. */
export type Refused =
  | WhyNotStart
  /** The text of the issue is no longer the one that was read: it went back to triage. */
  | 'text changed'
  | 'look again'
  | 'unreadable'
  | 'not written'

  /** The idea, or the work, is no longer where the page showed it. */
  | 'moved on'
  /** What was done for the issue before is still there: the person says where it starts from. */
  | 'has work'
  | 'private'
  | 'not saved'
  /** The issue was closed, or is not there any more. */
  | 'not open'
  /** An open pull request closes it already. */
  | 'has pull'
  /** The text that was read is not known any more. */
  | 'read again'
  /** The order is not the one that the page showed. */
  | 'other order'
  | 'too many'
  | 'unreadable next'
  /** No container can be started on this computer now. */
  | 'no environment'

  /** Another pull request is being merged. */
  | 'merging'

  /** The scripts of the repository are not those that the page showed. */
  | 'other checks';
