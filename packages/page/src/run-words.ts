import type { Failure, RunState, RunStep, RunTrouble } from '@monster-oven/core';
import { nameOf, pullName } from './cards.tsx';
import type { Words } from './languages/english.ts';
import { visible } from './next-order.ts';
import { requestOf } from './run-asked.tsx';
import { problem } from './words.ts';

/** Why GitHub cannot say whether it has what was sent. */
export const sendingWaits = (words: Words, failure: Failure): string =>
  `${problem(words, failure)} ${words.run.sendingWaits}`;

export function runStepName({ run, trial }: Words, { what, is, name = '' }: RunStep): string {
  switch (what) {
    case 'copy':
    case 'packages':
      return trial[what];
    case 'before':
    case 'after':
    case 'last':
      return run.check(visible(name));
    case 'why':
      return is === 'stopped' ? run.noWhy : run.step.why;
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

/** At work, and no step runs: before the first, or after one. */
const between = ({ run }: Words, steps: readonly RunStep[]): string =>
  steps.every(({ is }) => is === 'waiting') ? run.begins : run.looks;

/** What is moving is the title. Of one that has stopped, what does not pass. */
export function runHeading(words: Words, its: RunState): string {
  const { run } = words;
  const { now, steps } = its;
  if (now.is === 'ready') {
    const is = requestOf(its)?.is;
    if (is === 'changed') return run.asked.changedTitle;
    return is === 'unchanged' ? run.asked.unchangedTitle : run.readyTitle;
  }
  if (now.is === 'at work' || now.is === 'sending') {
    const step = steps.find(({ is }) => is === 'running');
    if (step) return runStepName(words, step);
    return now.is === 'sending' ? run.is.sending : between(words, steps);
  }
  if (now.is === 'held' && now.trouble.why === 'failed twice' && now.trouble.of === 'checks red') {
    const red = steps.flatMap(({ name, is }) => (name !== undefined && is === 'red' ? [name] : []));
    if (red.length > 0) return run.notPassed(red.length, visible(red.join(', ')));
  }
  return runTitle(words, its);
}

/** The same on its card, where it is one of many. */
export function runState(words: Words, run: Run): string {
  const { glance: say } = words;
  if (run.now.is === 'question') return say.asks;
  return run.now.is === 'ready' ? say.finished : runTitle(words, run);
}

/** Why it does not go on, and what the person can do. */
export function runTrouble(
  words: Words,
  trouble: RunTrouble,
  its: Pick<RunState, 'ofPull' | 'asked' | 'wentBack'> & Partial<Pick<RunState, 'steps'>> = {},
): string {
  const { run } = words;
  const { ofPull } = its;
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
      if (requestOf(its)?.is === 'going') {
        // What was asked for is done once it is read again: then something else did not work out.
        const isDone = its.steps?.some(({ what, is }) => what === 'review' && is !== 'waiting');
        return isDone ? run.failedTwice[trouble.of] : run.asked.held;
      }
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
export function runLine(words: Words, its: RunState): string | undefined {
  const { run, trial } = words;
  const { now, steps } = its;
  if (now.is === 'held') return runTrouble(words, now.trouble, its);
  if (now.is === 'question') return visible(now.question.question);
  if (now.is === 'sending' && now.waits) return sendingWaits(words, now.waits);
  if (now.is !== 'at work' && now.is !== 'sending') return undefined;
  const step = steps.find(({ is }) => is === 'running');
  if (!step) return now.is === 'sending' ? run.sendingText : between(words, steps);
  const name = runStepName(words, step);
  return step.ms === undefined ? name : `${name}, ${trial.took(step.ms)}`;
}
