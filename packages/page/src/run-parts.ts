import type { RunState, RunStep } from '@monster-oven/core';

/**
 * The steps of a work in the few parts that a person follows. All of its page asks it here, so that
 * two places never say two things.
 */

export const PARTS = ['before', 'test', 'change', 'review', 'text', 'sending'] as const;
export type PartName = (typeof PARTS)[number];

/** `stopped`: it has begun, and nothing of it goes on. */
export type PartIs = 'waiting' | 'running' | 'done' | 'failed' | 'stopped';

export interface RunPart {
  readonly name: PartName;
  readonly is: PartIs;
  readonly ms?: number;
  readonly steps: readonly RunStep[];
}

const PART_OF: Readonly<Record<Exclude<RunStep['what'], 'why'>, PartName>> = {
  ...{ copy: 'before', packages: 'before', before: 'before' },
  ...{ test: 'test', fails: 'test' },
  ...{ change: 'change', asked: 'change', after: 'change', base: 'change', solve: 'change' },
  ...{ review: 'review', 'fails again': 'review', last: 'review' },
  text: 'text',
  ...{ branch: 'sending', commit: 'sending', pull: 'sending', update: 'sending' },
};

const BAD: readonly RunStep['is'][] = ['red', 'too long', 'unclear'];
/** Nothing of it goes on. */
const STILL: readonly RunState['now']['is'][] = ['held', 'question', 'ready', 'opened', 'stopped'];

type Run = Pick<RunState, 'steps' | 'now' | 'ofPull' | 'spent'>;

function howIs(steps: readonly RunStep[], { now, steps: all }: Run): PartIs {
  const has = (...these: readonly RunStep['is'][]) => steps.some(({ is }) => these.includes(is));
  if (has('running')) return 'running';
  // It is there only after two tries that were not good, whatever each step says of itself.
  if (STILL.includes(now.is) && steps.some(({ what }) => what === 'why')) return 'failed';
  if (steps.every(({ is }) => is === 'green')) return 'done';
  if (steps.every(({ is }) => is === 'waiting')) return 'waiting';
  // One that goes on does again what was not good.
  if (STILL.includes(now.is)) return has(...BAD) ? 'failed' : 'stopped';
  const isHere = now.is !== 'waiting' && !all.some(({ is }) => is === 'running');
  return isHere ? 'running' : 'waiting';
}

/** Whether each step was done once: of one that is done again only the last time is there. */
const isEachOnce = ({ steps, spent }: Run): boolean =>
  spent !== undefined && spent - steps.reduce((sum, { ms = 0 }) => sum + ms, 0) < 1_000;

export function partsOf(run: Run): readonly RunPart[] {
  // A pull request begins where its base has moved.
  const partOf = ({ what }: RunStep): PartName => {
    // It is the last of all, and of the part that had come to run.
    if (what === 'why') return lastPart;
    return run.ofPull && what === 'base' ? 'before' : PART_OF[what];
  };
  const ran = run.steps.findLast(
    ({ what, is }) => what !== 'why' && is !== 'waiting' && is !== 'not run',
  );
  const lastPart = ran ? partOf(ran) : 'before';
  const isShown = ({ what, is }: RunStep) => {
    if (is === 'not run') return false;
    // It waits for another yes: what is there is of a sending that did not go.
    if (run.now.is === 'ready' && what !== 'why' && PART_OF[what] === 'sending') return false;
    // Only when the base moves, which is not known before.
    return run.ofPull === true || is !== 'waiting' || (what !== 'base' && what !== 'solve');
  };
  const shown = run.steps.filter(isShown);
  const isTimed = isEachOnce(run);
  return PARTS.flatMap((name) => {
    const steps = shown.filter((step) => partOf(step) === name);
    if (steps.length === 0) return [];
    const ran = steps.flatMap(({ ms }) => ms ?? []);
    const ms = ran.reduce((sum, one) => sum + one, 0);
    return [{ name, is: howIs(steps, run), ...(isTimed && ran.length > 0 && { ms }), steps }];
  });
}
