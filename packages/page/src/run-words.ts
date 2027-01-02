import type { Failure, RunState, RunStep, RunTrouble } from '@monster-oven/core';
import { nameOf, pullName } from './cards.tsx';
import type { Words } from './languages/english.ts';
import { visible } from './next-order.ts';
import { problem } from './words.ts';

/** Why GitHub cannot say whether it has what was sent. */
export const sendingWaits = (words: Words, failure: Failure): string =>
  `${problem(words, failure)} ${words.run.sendingWaits}`;

export function runStepName({ run, trial }: Words, { what, name = '' }: RunStep): string {
  switch (what) {
    case 'copy':
    case 'packages':
      return trial[what];
    case 'before':
      return run.checkBefore(name);
    case 'after':
      return run.checkAfter(name);
    case 'last':
      return run.checkLast(name);
    default:
      return run.step[what];
  }
}

type Run = Pick<RunState, 'now' | 'ofPull'>;

/** An issue, or a pull request that is open already. */
export const runName = (repository: string, { number, ofPull }: RunState): string =>
  ofPull ? `${repository}, ${pullName(number)}` : nameOf(repository, number);

export function runTitle({ run }: Words, { now, ofPull }: Run): string {
  if (now.is === 'held' && now.trouble.why === 'paused') return run.paused;
  return ofPull && now.is === 'opened' ? run.ofPull.opened : run.is[now.is];
}

/** The same on its card, where it is one of many. */
export function runState(words: Words, run: Run): string {
  const { glance: say } = words;
  if (run.now.is === 'question') return say.asks;
  return run.now.is === 'ready' ? say.finished : runTitle(words, run);
}

/** Why it does not go on, and what the person can do. */
export function runTrouble(words: Words, trouble: RunTrouble, ofPull?: RunState['ofPull']): string {
  const { run } = words;
  if (ofPull) {
    if (trouble.why === 'already there') return run.ofPull.alreadyThere;
    if (trouble.why === 'change too large') return run.ofPull.tooLarge;
    if (trouble.why === 'other now') return run.ofPull.otherNow;
    if (trouble.why === 'cannot send' && trouble.of !== 'unfit') {
      return run.ofPull[trouble.of](visible(trouble.files.join(', ')));
    }
  }
  switch (trouble.why) {
    case 'github':
      return problem(words, trouble.failure);
    case 'limit':
      return trouble.until === undefined ? run.limit : run.limitUntil(trouble.until);
    case 'not green before':
      return run.notGreenBefore(visible(trouble.names.join(', ')));
    case 'protected':
      return run.protectedFiles(visible(trouble.files.join(', ')));
    case 'not text':
      return run.notTextFiles(visible(trouble.files.join(', ')));
    case 'other now':
      return run.otherNow[trouble.than];
    case 'failed twice':
      return `${run.failedTwice[trouble.of]} ${run.failedNext}`;
    case 'other account':
      return run.otherAccount(visible(trouble.account));
    case 'cannot send':
      return run.cannotSend[trouble.of](visible(trouble.files.join(', ')));
    case 'not taken': {
      const { of, said } = trouble;
      const parts = [
        run.notTaken[of],
        ...(said === undefined ? [] : [run.gitHubSays(visible(said))]),
      ];
      return [...parts, run.notTakenNext].join(' ');
    }
    case 'gave up':
      return run.gaveUp[trouble.gaveUp.why];
    default:
      return run.trouble[trouble.why];
  }
}

/** What is really happening, or why nothing is. Only what the engine has told. */
export function runLine(words: Words, { now, steps, ofPull }: RunState): string | undefined {
  const { run, trial } = words;
  if (now.is === 'held') return runTrouble(words, now.trouble, ofPull);
  if (now.is === 'question') return visible(now.question.question);
  if (now.is === 'sending' && now.waits) return sendingWaits(words, now.waits);
  if (now.is !== 'at work' && now.is !== 'sending') return undefined;
  const step = steps.find(({ is }) => is === 'running');
  if (!step) return now.is === 'sending' ? run.sendingText : run.looks;
  const name = runStepName(words, step);
  return step.ms === undefined ? name : `${name}, ${trial.took(step.ms)}`;
}
