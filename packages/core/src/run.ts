import { isTestCheck, type ChangedFile } from './change.ts';
import { isToConfirm } from './changes.ts';
import type { Failure } from './failure.ts';
import type { IdeaQuestion } from './idea.ts';
import type { JournalState } from './journal.ts';
import type { IssueRef, OpenIssue, Size } from './next.ts';
import type { GoesOut, Made, SendStep, SendTrouble, Solved } from './sending.ts';
import type { Answered, Closed, Ended, GaveUp } from './session.ts';
import type { RepositoryState } from './state.ts';
import type { Trial, TrialStep, TrialTrouble } from './trial.ts';

/** One step of an issue that Claude does, as it really is. */
export interface RunStep {
  readonly what:
    | 'copy'
    | 'packages'
    /** A check of the repository, before anything is changed. */
    | 'before'
    /** Claude writes the test. */
    | 'test'
    /** The program sees it fail: here green means that it did. */
    | 'fails'
    /** Claude writes the change. */
    | 'change'
    /** Claude changes what the person wants otherwise, once they have read the work. */
    | 'asked'
    /** Claude says what does not go, after two tries. It is the last, whatever it was at. */
    | 'why'
    /** A check of the repository, with the change. */
    | 'after'
    /** The change is put on the base as it is now, when that has moved. */
    | 'base'
    /** Another session of Claude solves what the two have changed both. */
    | 'solve'
    /** Another session of Claude looks for what is wrong, and puts it right. */
    | 'review'
    /** The same as `fails`, when the review has changed the tests. */
    | 'fails again'
    /** A check of the repository, with the change as the review left it. */
    | 'last'
    /** Claude writes the title and the text of the pull request. */
    | 'text'
    | SendStep;
  /** Of the check. */
  readonly name?: string;
  readonly is: TrialStep['is'];
  /** How long it took, or has taken until now. */
  readonly ms?: number;
  /** The end of what it printed, when it did not go well. */
  readonly printed?: string;
}

/** Why what Claude did was not good, as the program saw it. */
export type Missed =
  | 'nothing changed'
  /** The first task changed something else than tests. */
  | 'not only tests'
  | 'test passes'
  | 'checks red'
  /** The turn ended, and what it was for was not given. */
  | 'nothing given'
  /** The title is not as the repository wants it. */
  | 'other title'
  /** The marks of a conflict are still in the files. */
  | 'still in conflict'
  /** With a conflict that was solved it is more than a small change. */
  | 'too large now';

/** What was fixed when an issue began: with another one, what was done is not what is asked. */
export type WhatItRestsOn =
  | 'text'
  | 'base'
  | 'checks'
  /** The base does not have the commit any more from which the work began. */
  | 'history';

/** Why an issue does not go on by itself. What was done is kept. */
export type RunTrouble =
  | {
      readonly why:
        | Exclude<Ended, 'done' | 'stopped' | 'limit'>
        | Exclude<TrialTrouble['why'], 'github'>
        | 'no skill'
        | 'not ready'
        | 'not written'
        | 'not filled'
        | 'no packages'
        /** By the person. */
        | 'paused'
        /** The review left something for which the change should not be merged. */
        | 'serious'
        /** The base has all of it already. */
        | 'already there'
        /** It was put on the base twice, and each time the base moved meanwhile. */
        | 'base moves'
        /** The program was closed, or killed. */
        | 'interrupted'
        | 'to confirm'
        | 'not listed';
    }
  /** `until`: when it ends, in milliseconds. */
  | { readonly why: 'limit'; readonly until?: number }
  | { readonly why: 'github'; readonly failure: Failure }
  /** These checks were not green before anything was changed. */
  | { readonly why: 'not green before'; readonly names: readonly string[] }
  | { readonly why: 'gave up'; readonly gaveUp: GaveUp }
  | { readonly why: 'protected' | 'not text'; readonly files: readonly string[] }
  /** `base gone`: GitHub does not have the base, or the commit from which the work began. */
  | { readonly why: 'other now'; readonly than: WhatItRestsOn | 'base gone' }
  | { readonly why: 'change too large' }
  /** `words`: what does not go, as Claude says it. Not there when it did not say it. */
  | { readonly why: 'failed twice'; readonly of: Missed; readonly words?: string }
  | SendTrouble;

/** Whether to take it up again can help. */
export const canGoOn = (trouble: RunTrouble): boolean =>
  ![
    ...['change too large', 'other now', 'cannot send', 'not ours', 'already there'],
    ...['pull closed', 'no conflict'],
  ].includes(trouble.why) && !(trouble.why === 'gave up' && trouble.gaveUp.why !== 'blocked');

/** Whether words of the person can help Claude to go on. */
export const takesHint = (trouble: RunTrouble): boolean =>
  trouble.why === 'failed twice' || (trouble.why === 'gave up' && canGoOn(trouble));

export type RunNow =
  /** The steps say at what. */
  | { readonly is: 'at work' | 'pausing' | 'stopping' | 'ready' }
  /** Another issue, or an idea, has the place. */
  | { readonly is: 'waiting' }
  | { readonly is: 'question'; readonly question: IdeaQuestion }
  | { readonly is: 'held'; readonly trouble: RunTrouble }
  /** To GitHub. `waits`: why GitHub cannot say whether it has it. */
  | { readonly is: 'sending'; readonly waits?: Failure }
  /** Its pull request is there. From the next read of GitHub that is its card. */
  | { readonly is: 'opened'; readonly number: number; readonly url: string }
  /** Its issue went back to triage, and what was done is still on the computer. */
  | {
      readonly is: 'stopped';
      readonly cannot?: WhyNotGoOn;
      /** `asked`: a request had left before the stop, and it is not known yet what it did. */
      readonly onGitHub?: 'asked' | Made;
    };

/** Why a stopped one can only begin again: what is another since then, or how it had ended. */
export type WhyNotGoOn = WhatItRestsOn | 'trouble';

/** Where an issue that was stopped starts from. `zero` deletes what was done. */
export type StartFrom = 'there' | 'zero';

const WITH_PLACE: readonly RunNow['is'][] = ['at work', 'pausing', 'stopping', 'waiting'];
/** What only waits for the person leaves the place to the others. */
export const hasPlace = ({ is }: RunNow): boolean => WITH_PLACE.includes(is);

/** One thing that the review found. In Claude's words: it is shown, and never run. */
export interface Finding {
  /** A file, and its line when there is one. */
  readonly where: string;
  readonly what: string;
  /** The same for the pull request, in the language of the repository. */
  readonly inPull?: string;
  /** A change should not be merged with it. */
  readonly serious: boolean;
  readonly is: 'fixed' | 'left';
  /** What was done about it, or why nothing was. */
  readonly why: string;
}

export interface Review {
  readonly findings: readonly Finding[];
  /** What could not be looked at or tried. Empty when nothing was left out. */
  readonly notTried: string;
  /** The same for the pull request, in the language of the repository. */
  readonly notTriedInPull?: string;
}

/** What the pull request says: all of it, as it would be on GitHub. */
export interface PullText {
  readonly title: string;
  readonly body: string;
}

/** What the person wanted changed in a finished work, and what came of it. */
export interface Requested {
  readonly text: string;
  /** Not there until Claude has given it. */
  readonly answer?: Pick<Answered, 'words' | 'notTried'>;
  /**
   * What is different since the person read the work, as the program saw it. None when nothing is,
   * and not there as long as that is not known. Their lines are asked for apart.
   */
  readonly files?: readonly Omit<ChangedFile, 'lines'>[];
}

/** At once, or only once it is on the base as it is now. */
export type Back = 'as it was' | 'on the new base';

/** An issue that Claude does. */
export interface RunState extends OpenIssue, IssueRef {
  readonly id: string;
  /** It is a pull request that is open, and no issue: the number, title and address are its own. */
  readonly ofPull?: true;
  /** Of its repository. */
  readonly name: string;
  readonly base: string;
  /** From which it began. */
  readonly commit?: string;
  readonly steps: readonly RunStep[];
  /** Claude does the same task again, after the program saw that it was not good. */
  readonly again: boolean;
  /** As they were when the program looked last. Their lines are asked for apart. */
  readonly files: readonly Omit<ChangedFile, 'lines'>[];
  /** Once the review has said what it found. */
  readonly review?: Review;
  readonly solved?: readonly Solved[];
  /** Once it is written: always there when it is `ready`. */
  readonly pull?: PullText;
  readonly out?: GoesOut;
  /** The last is that of now. */
  readonly asked?: readonly Requested[];
  /** A change of it can be asked for: it is ready, and nothing of it is on GitHub. */
  readonly canAsk?: true;
  /** The work of before the last request can be had back. */
  readonly back?: Back;
  /** It is that, since the person wanted it back. */
  readonly wentBack?: Back;
  /** What the person is writing of a change, and has not asked for. */
  readonly unsent?: string;
  /** The same of a hint for Claude, which has stopped. */
  readonly hint?: string;
  /** It was ready before, and the person had sent it: now it can be another. */
  readonly wasRead?: true;
  /** Claude was at work after that look: what it changed since is not known. */
  readonly isOld?: true;
  /**
   * In ms, for how long something of it ran, each time that it ran: never what it waited for.
   * Without it, that is not known.
   */
  readonly spent?: number;
  readonly now: RunNow;
}

export type WhyNotStart =
  | 'full'
  /** Claude does one issue at a time, and is at another. */
  | 'at work'
  | 'not listed'
  /** The rules of its repository are to confirm again. */
  | 'to confirm'
  /** The person has not said how its branches and its pull requests are called. */
  | 'no names'
  /** The person has not said which checks run. */
  | 'no checks'
  /** None of them runs the tests. */
  | 'no test'
  /** The checks of a repository are being tried. */
  | 'already trying'
  | 'no journal'
  | 'not ready';

/** The first reason, if any, for which an issue cannot start now. */
export function whyNotStart({
  size,
  repository,
  ...now
}: {
  readonly size: Size;
  readonly repository: RepositoryState | undefined;
  readonly runs?: readonly { readonly now: RunNow }[];
  readonly trial?: Trial | undefined;
  readonly journal: JournalState;
  readonly environment: Closed;
}): WhyNotStart | undefined {
  if (size !== 'short') return 'full';
  if (now.runs?.some((run) => hasPlace(run.now))) return 'at work';
  if (!repository) return 'not listed';
  if (isToConfirm(repository)) return 'to confirm';
  if (!repository.profile.choices.names) return 'no names';
  if (!repository.ownChecks?.length) return 'no checks';
  if (!repository.ownChecks.some(isTestCheck)) return 'no test';
  if (now.trial && now.trial.is !== 'over') return 'already trying';
  if (now.journal !== 'usable') return 'no journal';
  return now.environment === 'ready' ? undefined : 'not ready';
}
