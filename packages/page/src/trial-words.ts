import { resultOf, type Trial, type TrialStep } from '@monster-oven/core';
import type { Words } from './languages/english.ts';

export const stepName = ({ trial }: Words, { what, name }: TrialStep): string =>
  what === 'check' ? (name ?? '') : trial[what];

export const whenOf = ({ trial: say }: Words, at: number): string =>
  new Date(at).toDateString() === new Date().toDateString() ? say.today(at) : say.on(at);

/** What a trial is doing, or how it went, in a few words. */
export function trialTitle({ trial: say }: Words, trial: Trial): string {
  const result = resultOf(trial);
  if (result) return say.result[result];
  return trial.is === 'stopping' ? say.stopping : say.running;
}

/** The step that runs now. */
export function trialNow(words: Words, { steps }: Trial): string | undefined {
  const now = steps.find(({ is }) => is === 'running');
  return now && words.trial.now(stepName(words, now));
}
