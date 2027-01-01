import type { RunNow, RunState, RunStep, RunTrouble } from '@monster-oven/core';
import type { Words } from './languages/english.ts';
import { visible } from './next-order.ts';
import { problem } from './words.ts';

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

export const runTitle = ({ run }: Words, now: RunNow): string =>
  now.is === 'held' && now.trouble.why === 'paused' ? run.paused : run.is[now.is];

/** Why it does not go on, and what the person can do. */
export function runTrouble(words: Words, trouble: RunTrouble): string {
  const { run } = words;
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
    case 'gave up':
      return run.gaveUp[trouble.gaveUp.why];
    default:
      return run.trouble[trouble.why];
  }
}

/** What is really happening, or why nothing is. Only what the engine has told. */
export function runLine(words: Words, { now, steps }: RunState): string | undefined {
  const { run, trial } = words;
  if (now.is === 'held') return runTrouble(words, now.trouble);
  if (now.is === 'question') return visible(now.question.question);
  if (now.is !== 'at work') return undefined;
  const step = steps.find(({ is }) => is === 'running');
  if (!step) return run.looks;
  const name = runStepName(words, step);
  return step.ms === undefined ? name : `${name}, ${trial.took(step.ms)}`;
}
