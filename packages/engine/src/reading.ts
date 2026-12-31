import type { Failure, FailureKind } from '@monster-oven/core';
import { GhFailure, type Gh } from './gh.ts';
import { readOpen, type Rate, type ReadOpen } from './read-open.ts';
import type { Ids } from './read-profile.ts';

const EVERY_MS = 60_000;
const HOUR_MS = 3_600_000;
/** A fifth of the limit, spread over the hour: with one round at once it stays under a quarter. */
const SHARE = 1 / 5;
/** What a read costs, measured: for one of which GitHub does not say it. */
const USUAL: Pick<Rate, 'cost' | 'limit'> = { cost: 2, limit: 5000 };

/** These concern one repository. Any other holds for all of them. */
const OF_ONE: ReadonlySet<FailureKind> = new Set(['not found', 'unexpected']);

/** What is known of one repository. What was read before a failure stays. */
export interface Known {
  readonly open?: ReadOpen & { readonly readAt: number };
  readonly failure?: Failure;
}

export interface Reading {
  start(): void;
  /** After a change of the list: what was never read is read now. */
  wake(): void;
  of(id: number): Known;
  /** Why none can be read. */
  failure(): Failure | undefined;
  /** Until when nothing is read, because little is left of GitHub's limit. */
  restsUntil(): number | undefined;
  stop(): void;
}

/** The pauses are counted on it: the computer's own clock can be put right in the meantime. */
const now = () => performance.now();

const pauseFor = ({ cost, limit } = USUAL) => (cost * HOUR_MS) / (limit * SHARE);

function failureOf(error: unknown): Failure {
  if (error instanceof GhFailure) {
    const { kind, until } = error;
    return { kind, ...(until === undefined ? {} : { until }) };
  }
  // Its name alone: the words of an error can hold what GitHub said.
  console.error(`An answer of GitHub was not understood: ${(error as Error).name}`);
  return { kind: 'unexpected' };
}

/** Reads what is open in every repository, over and over. Nothing of it leaves the memory. */
export function createReading(gh: Gh, list: () => readonly Ids[]): Reading {
  const known = new Map<number, Known>();
  const triedAt = new Map<number, number>();
  let failure: Failure | undefined;
  let restsUntil: number | undefined;
  let next = 0;
  let heldUntil = 0;
  let timer: NodeJS.Timeout | undefined;
  let reading = false;
  let on = false;
  // A function, so that each wait is followed by a fresh look.
  const isOn = () => on;
  const isHeld = () => now() < heldUntil;
  const isNew = ({ id }: Ids) => !triedAt.has(id);

  /** From a minute to an hour: the clocks of the computer and of GitHub can disagree. */
  function hold(until = 0): number {
    const wait = Math.min(Math.max(until - Date.now(), EVERY_MS), HOUR_MS);
    heldUntil = now() + wait;
    return Date.now() + wait;
  }

  function forgetOthers(): void {
    const ids = new Set(list().map(({ id }) => id));
    if (ids.size === 0) failure = undefined;
    for (const id of triedAt.keys()) {
      if (ids.has(id)) continue;
      triedAt.delete(id);
      known.delete(id);
    }
  }

  /** The pause that it asks for. */
  async function readOne(one: Ids): Promise<number> {
    const { id } = one;
    let rate: Rate | undefined;
    try {
      const read = await readOpen(gh, one);
      rate = read.rate;
      known.set(id, { open: { ...read.answer, readAt: Date.now() } });
      failure = undefined;
    } catch (error) {
      const why = failureOf(error);
      if (OF_ONE.has(why.kind)) {
        known.set(id, { ...known.get(id), failure: why });
        failure = undefined;
      } else {
        failure = why;
        hold(why.until);
        return pauseFor();
      }
    }
    triedAt.set(id, now());
    if (rate && rate.remaining < rate.limit * SHARE) {
      restsUntil = hold(rate.resetsAt);
    }
    return pauseFor(rate);
  }

  async function round(): Promise<void> {
    clearTimeout(timer);
    reading = true;
    const start = now();
    const isWhole = start >= next;
    if (isWhole) restsUntil = undefined;
    // The one that waits longest first: a round that is cut short leaves none always behind.
    const due = list()
      .filter((one) => isWhole || isNew(one))
      .toSorted((one, other) => (triedAt.get(one.id) ?? 0) - (triedAt.get(other.id) ?? 0));
    let pause = 0;
    for (const one of due) {
      pause += await readOne(one);
      if (!isOn()) return;
      if (isHeld()) break;
    }
    reading = false;
    forgetOthers();
    next = Math.max(isWhole ? start + Math.max(EVERY_MS, pause) : next + pause, heldUntil);
    timer = setTimeout(() => void round(), next - now());
    wake();
  }

  function wake(): void {
    if (!on || reading) return;
    forgetOthers();
    if (!isHeld() && list().some(isNew)) void round();
  }

  return {
    start() {
      on = true;
      void round();
    },
    wake,
    of: (id) => known.get(id) ?? {},
    failure: () => failure,
    restsUntil: () => restsUntil,
    stop() {
      on = false;
      clearTimeout(timer);
    },
  };
}
