import type { Failure, FailureKind, LastVersions } from '@monster-oven/core';
import { GhFailure, type Gh } from './gh.ts';
import type { Watch } from './next.ts';
import type { Rate, Spent } from './rate.ts';
import type { ReadMerged } from './read-merged.ts';
import { readOpen, type ReadOpen } from './read-open.ts';
import type { Ids } from './read-profile.ts';

const EVERY_MS = 60_000;
const RULES_EVERY_MS = 5 * EVERY_MS;
const HOUR_MS = 3_600_000;
/** A fifth of the limit, spread over the hour: with one round at once it stays under a quarter. */
const SHARE = 1 / 5;
/** What a read costs, measured: for one of which GitHub does not say it. */
const USUAL: Pick<Rate, 'cost' | 'limit'> = { cost: 2, limit: 5000 };
const USUAL_RULES: typeof USUAL = { cost: 4, limit: 5000 };

/** These concern one repository. Any other holds for all of them. */
const OF_ONE: ReadonlySet<FailureKind> = new Set(['not found', 'unexpected']);

/** What is known of one repository. What was read before a failure stays. */
export interface Known {
  readonly open?: ReadOpen & { readonly readAt: number };
  readonly merged?: readonly ReadMerged[];
  readonly versions?: LastVersions;
  readonly failure?: Failure;
  /** Its rules could not be read again: they can have changed. */
  readonly rulesNotRead?: true;
}

export interface Reading {
  start(): void;
  /** After a change of the list: what was never read is read now. */
  wake(): void;
  /** One that changed by our hand: it does not wait for its turn. */
  readSoon(id: number): void;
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

/** From a minute to an hour: the clocks of the computer and of GitHub can disagree. */
const waitFor = (until = 0) => Math.min(Math.max(until - Date.now(), EVERY_MS), HOUR_MS);

/**
 * Reads what is open in every repository, over and over, and more rarely its rules, by
 * `readRules`. Nothing of what is open leaves the memory.
 */
export function createReading<T extends Ids>(
  gh: Gh,
  list: () => readonly T[],
  readRules: (one: T) => Promise<Spent>,
  watch: Pick<Watch, 'ask'>,
  readMerged: (one: T) => Promise<{
    readonly list: readonly ReadMerged[];
    readonly versions: LastVersions;
    readonly rate: Rate | undefined;
  }>,
): Reading {
  const known = new Map<number, Known>();
  const triedAt = new Map<number, number>();
  const rulesTriedAt = new Map<number, number>();
  const rulesNotRead = new Set<number>();
  /** Up to when the reads of the rules have taken their share of GitHub's other limit. */
  let rulesPaidUntil = 0;
  let rulesRestUntil = 0;
  let failure: Failure | undefined;
  let restsUntil: number | undefined;
  let next = 0;
  /** From the start of a round to that of the next one: with many repositories it is longer. */
  let every = EVERY_MS;
  let heldUntil = 0;
  let timer: NodeJS.Timeout | undefined;
  let reading = false;
  let on = false;
  // A function, so that each wait is followed by a fresh look.
  const isOn = () => on;
  const isHeld = () => now() < heldUntil;
  const isNew = ({ id }: Ids) => !triedAt.has(id);

  function hold(until?: number): number {
    const wait = waitFor(until);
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
      rulesTriedAt.delete(id);
      rulesNotRead.delete(id);
    }
  }

  /** At the round before the five minutes are over: at the next one it would be late. */
  const rulesAreDue = ({ id }: Ids) =>
    now() - (rulesTriedAt.get(id) ?? -Infinity) > RULES_EVERY_MS - 1.5 * every;
  /** What the reads of five minutes take can be taken at once, as at the start. */
  const rulesCanBeRead = () =>
    now() >= rulesRestUntil && rulesPaidUntil - now() < RULES_EVERY_MS && !isHeld();

  /** The pause that it asks for. */
  async function readOne(one: T): Promise<number> {
    const { id } = one;
    let rate: Rate | undefined;
    let cost = 0;
    try {
      const { ids, told } = watch.ask(id);
      const read = await readOpen(gh, one, ids);
      rate = read.rate;
      told(read.next);
      const open = { ...read.answer, readAt: Date.now() };
      // Together but for the first time: one that was just merged would be in neither.
      if (!known.get(id)?.merged) known.set(id, { ...known.get(id), open });
      try {
        const merged = await readMerged(one);
        cost = merged.rate?.cost ?? 0;
        known.set(id, { open, merged: merged.list, versions: merged.versions });
      } catch (error) {
        known.set(id, { ...known.get(id), open });
        throw error;
      }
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
    return pauseFor(rate && { ...rate, cost: rate.cost + cost });
  }

  async function readRulesOf(one: T): Promise<number> {
    const { id } = one;
    const start = now();
    let spent: Spent = {};
    try {
      spent = await readRules(one);
      rulesNotRead.delete(id);
    } catch (error) {
      const why = failureOf(error);
      if (why.kind === 'limit') {
        // It can be the limit of the rules alone. If it is not, the next read of what is open says so.
        rulesRestUntil = now() + waitFor(why.until);
        return 0;
      }
      if (!OF_ONE.has(why.kind)) {
        failure = why;
        hold(why.until);
        return 0;
      }
      rulesNotRead.add(id);
    }
    rulesTriedAt.set(id, start);
    const { graphql, rest } = spent;
    rulesPaidUntil = Math.max(now(), rulesPaidUntil) + pauseFor(rest ?? USUAL_RULES);
    if (rest && rest.remaining < rest.limit * SHARE) {
      rulesRestUntil = now() + waitFor(rest.resetsAt);
    }
    return graphql ? pauseFor(graphql) : 0;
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
    // Apart from the others, by their own waits: with many, only some have their turn in a round.
    const rulesDue = list()
      .filter((one) => (isWhole || !rulesTriedAt.has(one.id)) && rulesAreDue(one))
      .toSorted((a, b) => (rulesTriedAt.get(a.id) ?? 0) - (rulesTriedAt.get(b.id) ?? 0));
    for (const one of rulesDue) {
      if (!rulesCanBeRead()) break;
      pause += await readRulesOf(one);
      if (!isOn()) return;
    }
    reading = false;
    forgetOthers();
    if (isWhole) every = Math.max(EVERY_MS, pause);
    next = Math.max(isWhole ? start + every : next + pause, heldUntil);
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
    readSoon(id) {
      triedAt.delete(id);
      wake();
    },
    of: (id) => ({
      ...known.get(id),
      ...(rulesNotRead.has(id) || now() < rulesRestUntil ? { rulesNotRead: true } : {}),
    }),
    failure: () => failure,
    restsUntil: () => restsUntil,
    stop() {
      on = false;
      clearTimeout(timer);
    },
  };
}
