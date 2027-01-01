import type { TrialStep } from '@monster-oven/core';
import type { Held } from './trial-box.ts';

interface Shown {
  readonly is: TrialStep['is'];
  readonly ms?: number;
  readonly printed?: string;
}
/** A step while the program does it. */
export type Live<Step extends Shown> = { -readonly [Key in keyof Step]: Step[Key] } & {
  /** Since when it runs, without the time of before. */
  from?: number;
};

/** One step, from the moment in which it begins to its end. `adds`: to the time that it had. */
export async function perform(
  step: Live<Shown>,
  { signal, adds = false }: { readonly signal: AbortSignal; readonly adds?: boolean },
  work: () => Promise<Held>,
): Promise<Held['is']> {
  const from = performance.now() - (adds ? (step.ms ?? 0) : 0);
  delete step.printed;
  Object.assign(step, { is: 'running', from });
  let held: Held = { is: 'unclear', printed: '' };
  try {
    held = await work();
  } finally {
    step.is = signal.aborted ? 'stopped' : held.is;
    step.ms = Math.round(performance.now() - from);
  }
  if (step.is !== 'green' && held.printed !== '') step.printed = held.printed;
  return step.is;
}

/** As it is at this moment. */
export const shownStep = <Step extends Shown>({
  from,
  ...step
}: Live<Step>): Omit<Live<Step>, 'from'> =>
  step.is === 'running' && from !== undefined
    ? { ...step, ms: Math.round(performance.now() - from) }
    : step;
