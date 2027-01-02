import {
  isSameIssue,
  type Failure,
  type IssueRef,
  type MergeTrouble,
  type OpenPull,
  type PullState,
  type State,
} from '@monster-oven/core';
import type { Words } from './languages/english.ts';
import { stateWords } from './open-words.ts';
import { problem as problemWords } from './words.ts';

/** Why a pull request is not merged, and what the person can do about it. */
export interface Stop {
  readonly title: string;
  readonly lines: readonly string[];
  readonly button?: { readonly label: string; readonly does: 'again' | 'rules' | 'solve' };
  readonly link?: { readonly label: string; readonly href: string };
}

/** Whether Claude can solve the conflict of a pull request, or what has become of it. */
export type Solving = 'can' | 'cannot' | 'at work' | 'just updated';

export function solvingOf({ runs, toSolve }: Pick<State, 'runs' | 'toSolve'>, pull: IssueRef) {
  const run = runs.find((one) => one.ofPull && isSameIssue(one, pull));
  if (run) return run.now.is === 'opened' ? 'just updated' : 'at work';
  return toSolve.some((one) => isSameIssue(one, pull)) ? 'can' : 'cannot';
}

interface Of {
  readonly url: string;
  /** Short. */
  readonly repository: string;
  readonly base: string;
  /** As it is now. Not there when it is not in the list any more. */
  readonly pull?: Pick<OpenPull, 'conflict' | 'state'> | undefined;
  readonly solving?: Solving;
  /** With which an update goes out. */
  readonly account?: string | undefined;
}

const namesOf = (state: Extract<PullState, { is: 'red' }>) =>
  state.failed.map(({ name }) => name).join(', ');

const noAnswer = ({ merge: { stop: say } }: Words): Stop => ({
  ...{ title: say.noAnswer, lines: [say.noAnswerText] },
  button: { label: say.again, does: 'again' },
});

function conflictStop({ merge, run }: Words, { url, base, solving, account }: Of): Stop {
  const { stop: say, seeGitHub } = merge;
  const { ofPull } = run;
  const title = say.conflict;
  const line = say.conflictText(base);
  const link = { label: seeGitHub, href: url };
  if (solving === 'can' && account !== undefined) {
    return {
      ...{ title, lines: [line, ofPull.solveText(account), ofPull.uses] },
      button: { label: ofPull.solve, does: 'solve' },
    };
  }
  if (solving === 'at work') return { title, lines: [line, ofPull.atWork] };
  return { title, lines: solving === 'cannot' ? [line, ofPull.cannotSolve] : [line], link };
}

function stateStop(words: Words, of: Of): Stop {
  const { url, pull } = of;
  const { stop: say } = words.merge;
  const again = { label: say.checksAgain, does: 'again' } as const;
  const { conflict, state } = pull ?? {};
  if (conflict === 'yes') return conflictStop(words, of);
  const why = state && stateWords(words.pull, state).why;
  switch (state?.is) {
    case 'red':
      return {
        ...{ title: say.red, lines: [say.redText(namesOf(state)), say.repair] },
        link: { label: say.seeWhy, href: `${url}/checks` },
      };
    case 'waiting':
      return { title: say.waiting, lines: [say.waitingText(why ?? '')], button: again };
    case 'unknown':
      return { title: say.notKnown, lines: [say.notKnownText(why ?? '')], button: again };
    default:
      if (conflict === 'not known yet') return noAnswer(words);
      return { title: say.otherState, lines: [say.otherStateText], button: again };
  }
}

const NOT_REACHED: readonly Failure['kind'][] = ['no network', 'no answer'];

export function stopOf(words: Words, trouble: MergeTrouble, of: Of): Stop {
  const { stop: say, seeGitHub, card } = words.merge;
  const { url, repository, base } = of;
  const onGitHub = { label: seeGitHub, href: url };
  const readAgain = { label: say.readAgain, does: 'again' } as const;
  const again = { label: say.again, does: 'again' } as const;
  switch (trouble.why) {
    case 'other commit':
      return {
        ...{ title: say.changed, lines: [say.changedText], button: readAgain },
        link: { label: say.seeDifferences, href: `${url}/commits` },
      };
    case 'another account':
      return { title: say.account, lines: [say.accountText], button: readAgain };
    case 'its state':
      return stateStop(words, of);
    case 'an update':
      return {
        ...{ title: say.update, lines: [say.updateText(base)] },
        link: { label: say.doUpdate, href: url },
      };
    case 'closed':
      return { title: say.closed, lines: [say.closedText], link: onGitHub };
    case 'merged already':
      return { title: say.mergedAlready, lines: [say.mergedText], link: onGitHub };
    case 'to confirm':
      return {
        ...{ title: say.rules, lines: [say.rulesText(repository)] },
        button: { label: card.seeRules, does: 'rules' },
      };
    case 'not told':
      return { title: say.notTold, lines: [say.notToldText(repository)], button: readAgain };
    case 'its author':
      return { title: say.draft, lines: [say.draftText], link: onGitHub };
    case 'a change':
      return { title: say.change, lines: [say.changeText], link: onGitHub };
    case 'your approval':
      return {
        ...{ title: say.yourApproval, lines: [say.yourApprovalText] },
        link: { label: card.approve, href: url },
      };
    case 'another approval':
      return {
        ...{ title: say.otherApproval, lines: [say.otherApprovalText(repository)] },
        link: onGitHub,
      };
    case 'other rules':
      return {
        ...{ title: say.otherRules, lines: [say.otherRulesText(repository)] },
        link: onGitHub,
      };
    case 'GitHub':
      return { title: say.blocked, lines: [say.blockedText], link: onGitHub };
    case 'an answer of GitHub':
      return noAnswer(words);
    case 'who can write':
      return { title: say.cannotWrite, lines: [say.cannotWriteText(repository)] };
    case 'refused': {
      const said = trouble.said === undefined ? [] : [say.refusedSaid(trouble.said)];
      return {
        ...{ title: say.refused, lines: [...said, say.refusedThen] },
        link: onGitHub,
      };
    }
    case 'github':
      return NOT_REACHED.includes(trouble.failure.kind)
        ? { title: say.unreachable, lines: [say.unreachableText], button: again }
        : { title: say.github, lines: [problemWords(words, trouble.failure)], button: again };
    case 'cut':
      return { title: say.cut, lines: [say.cutText], button: readAgain };
    case 'unexpected':
      return { title: say.unexpected, lines: [say.unexpectedText], button: again };
  }
}
