import { randomUUID } from 'node:crypto';
import {
  thingKey,
  type ActFor,
  type Begin,
  type Decision,
  type End,
  type Found,
  type Id,
  type Question,
  type Reason,
  type Said,
  type Thing,
} from '@monster-oven/core';
import type { Journal } from './journal.ts';

/** What an act answers. `unclear` also when its time has run out. */
export type Did =
  | { readonly outcome: 'done'; readonly found?: Found }
  | { readonly outcome: 'failed'; readonly reason: Reason }
  | 'unclear';

/** `running`: what does the act has not ended yet, so it can still happen. */
export type Asked =
  | { readonly happened: boolean; readonly found?: Found }
  | 'running'
  | 'unreachable'
  | 'cannot tell';

export interface ActKind<Input> {
  readonly name: string;
  on(input: Input): Thing;
  /** It always answers: it has a time limit of its own, or its thing would stay busy. */
  do(input: Input, act: string): Promise<Did>;
  /** Whether it happened, asked of the world. */
  ask(begin: Begin): Promise<Asked>;
  /** The kind of decision that it follows. */
  readonly after?: string;
  inputOf?(decision: Decision, acts: readonly ActFor[]): Input;
  /** `never`: it can never follow this decision any more. */
  stillMeant?(
    decision: Decision,
    acts: readonly ActFor[],
  ): Promise<boolean | 'never' | 'unreachable'>;
}

export type Ran =
  | {
      readonly begun: false;
      readonly why: 'stopped' | 'unknown kind' | 'busy' | 'not written';
    }
  /** `open`: its end is not known, or could not be written. It never means "not done". */
  | { readonly begun: true; readonly act: string; readonly ended: 'done' | 'failed' | 'open' };

export interface Acts {
  readonly run: <Input>(kind: ActKind<Input>, input: Input) => Promise<Ran>;
  /** Whether the decision is taken: true only once it is flushed. The same for those below. */
  readonly decide: (decision: Decision) => boolean;
  readonly question: (id: string, session: Id, state: Question['state']) => boolean;
  /** A failed attempt at a piece of work. */
  readonly attempt: (thing: Thing, session?: Id) => boolean;
  /** The acts that nobody but the owner can tell. */
  readonly waitingForOwner: () => readonly Begin[];
  readonly answerOf: (act: string, happened: boolean) => boolean;
  /** For whoever reads the world for another reason. Nothing is done again because of it. */
  readonly seen: (
    act: string,
    answer: { readonly happened: boolean; readonly found?: Found },
  ) => void;
  readonly stop: () => void;
}

/** Three times the limit after which GitHub ends a request: until then an act can still happen. */
export const QUIET_MS = 30_000;
const RUNNING_MS = 1_000;
const AGAIN_MS = { first: 5_000, most: 60_000 };

function checkKind(kind: ActKind<unknown>): void {
  const parts: (keyof ActKind<unknown>)[] = ['on', 'do', 'ask'];
  if (kind.after !== undefined) parts.push('inputOf', 'stillMeant');
  for (const part of parts) {
    if (typeof kind[part] !== 'function') {
      throw new Error(`the act "${kind.name}" does not say "${part}"`);
    }
  }
}

/** What was answered, or `other` when it threw. */
async function orElse<Answer, Other extends string>(
  ask: () => Promise<Answer>,
  other: Other,
): Promise<Answer | Other> {
  try {
    return await ask();
  } catch {
    return other;
  }
}

export function createActs(options: {
  readonly journal: Journal;
  readonly kinds: readonly ActKind<unknown>[];
  readonly quietMs?: number;
  readonly log?: (line: string) => void;
}): Acts {
  const { journal, kinds, quietMs = QUIET_MS, log = console.warn } = options;
  for (const kind of kinds) checkKind(kind);
  const byName = new Map(kinds.map((kind) => [kind.name, kind]));

  let stopped = false;
  /** Each passage of the journal to usable drops what was begun before it. */
  let round = 0;
  const timers = new Set<NodeJS.Timeout>();
  /** The acts whose `do` has not answered, each with the key of its thing. */
  const underWay = new Map<string, string>();
  /** Since when an act can no longer have been asked for again. */
  const quietSince = new Map<string, number>();
  /** Those that the world said to be still running, the last time that it was asked. */
  const runs = new Set<string>();
  const forOwner = new Set<string>();
  /** How many times more it was asked for, while a decision is being looked at. */
  const lookedAt = new Map<string, number>();
  const waitingForThing = new Map<string, Map<string, () => void>>();

  // Not the time of the day, which can be moved back.
  const clock = () => performance.now();

  function pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        resolve();
      }, ms);
      timers.add(timer);
    });
  }

  function dropTimers(): void {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }

  function* pauses(first: number): Generator<number, never> {
    for (let ms = first; ; ms = Math.min(ms * 2, AGAIN_MS.most)) yield ms;
  }

  /** What nobody waits for. Its error could hold a text. */
  function alone(kind: ActKind<unknown>, work: Promise<unknown>): void {
    work.catch(() => {
      log(`act at fault: ${kind.name}`);
    });
  }

  const write = (said: Said) => journal.write(said).written;
  const beginOf = (act: string) =>
    journal
      .memory()
      .open()
      .find((begin) => begin.act === act);

  function isBusy(key: string): boolean {
    const open = journal.memory().open();
    return open.some(({ on }) => thingKey(on) === key) || [...underWay.values()].includes(key);
  }

  function lookAtWaiting(key: string): void {
    const waiting = waitingForThing.get(key);
    waitingForThing.delete(key);
    for (const look of waiting?.values() ?? []) look();
  }

  /** False when it could not be written, or when the journal no longer holds the act. */
  function finish(act: string, end: Omit<End, 'entry' | 'act'>): boolean {
    const begin = beginOf(act);
    if (!begin || !write({ entry: 'end', act, ...end })) return false;
    quietSince.delete(act);
    runs.delete(act);
    forOwner.delete(act);
    if (begin.for !== undefined) lookAtDecision(begin.for);
    lookAtWaiting(thingKey(begin.on));
    return true;
  }

  async function settle(begin: Begin, kind: ActKind<unknown>): Promise<void> {
    const mine = round;
    const { act } = begin;
    const unreachable = pauses(AGAIN_MS.first);
    const running = pauses(RUNNING_MS);
    if (!quietSince.has(act)) quietSince.set(act, clock());
    for (;;) {
      const asked = clock();
      const answer = await orElse(() => kind.ask(begin), 'unreachable');
      if (mine !== round) return;

      if (answer === 'unreachable') {
        await pause(unreachable.next().value);
      } else if (answer === 'running') {
        runs.add(act);
        await pause(running.next().value);
      } else if (answer !== 'cannot tell' && answer.happened) {
        const { found } = answer;
        finish(act, { outcome: 'done', by: 'world', ...(found && { found }) });
        return;
      } else {
        // It can have ended just before this answer.
        if (runs.delete(act)) quietSince.set(act, asked);
        const left = quietMs - (asked - (quietSince.get(act) ?? asked));
        if (left > 0) {
          await pause(Math.ceil(left));
          continue;
        }
        if (answer === 'cannot tell') forOwner.add(act);
        else finish(act, { outcome: 'interrupted', by: 'world' });
        return;
      }
    }
  }

  async function perform(kind: ActKind<unknown>, input: unknown, decision?: string): Promise<Ran> {
    const on = kind.on(input);
    const key = thingKey(on);
    if (isBusy(key)) return { begun: false, why: 'busy' };
    const act = randomUUID();
    const begin: Begin = {
      entry: 'begin',
      act,
      kind: kind.name,
      on,
      ...(decision !== undefined && { for: decision }),
    };
    if (!write(begin)) return { begun: false, why: 'not written' };

    underWay.set(act, key);
    const did = await orElse(() => kind.do(input, act), 'unclear');
    underWay.delete(act);
    quietSince.set(act, clock());

    if (did !== 'unclear' && finish(act, { by: 'program', ...did })) {
      return { begun: true, act, ended: did.outcome };
    }
    // Its journal was set aside meanwhile: nothing is written of it, and its thing is free.
    if (!beginOf(act)) lookAtWaiting(key);
    else if (did === 'unclear' && !stopped && journal.state() === 'usable') {
      alone(kind, settle(begin, kind));
    }
    return { begun: true, act, ended: 'open' };
  }

  /** Whether the decision still asks for an act of this kind. */
  function isOwed(decision: string, kind: string): boolean {
    const memory = journal.memory();
    if (!memory.hasDecision(decision) || memory.isVoid(decision, kind)) return false;
    return !memory
      .actsFor(decision)
      .some((act) => act.kind === kind && (act.outcome !== 'interrupted' || act.everHappened));
  }

  /** Begins what the decision asks for, once it is known that it still holds. */
  async function follow(decision: Decision, kind: ActKind<unknown>): Promise<void> {
    const mine = round;
    const { decision: id } = decision;
    const pair = `${id}/${kind.name}`;
    const before = lookedAt.get(pair);
    lookedAt.set(pair, (before ?? 0) + 1);
    if (before !== undefined) return;
    const unreachable = pauses(AGAIN_MS.first);
    while (isOwed(id, kind.name)) {
      const look = lookedAt.get(pair);
      const acts = journal.memory().actsFor(id);
      const meant = await orElse(async () => kind.stillMeant?.(decision, acts), 'unreachable');
      if (mine !== round) return;
      if (meant === 'unreachable') {
        await pause(unreachable.next().value);
        continue;
      }
      // Something ended meanwhile: this is the answer to an old question.
      if (lookedAt.get(pair) !== look) continue;
      if (meant === 'never' && isOwed(id, kind.name)) {
        write({ entry: 'void', decision: id, kind: kind.name });
      }
      if (meant !== true || !isOwed(id, kind.name)) break;

      // From here to the beginning nothing waits, so nothing can change.
      lookedAt.delete(pair);
      const input = kind.inputOf?.(decision, journal.memory().actsFor(id));
      const key = thingKey(kind.on(input));
      if (isBusy(key)) {
        const waiting = waitingForThing.get(key) ?? new Map<string, () => void>();
        waitingForThing.set(key, waiting);
        waiting.set(pair, () => {
          alone(kind, follow(decision, kind));
        });
      } else await perform(kind, input, id);
      return;
    }
    lookedAt.delete(pair);
  }

  function lookAt(decision: Decision): void {
    if (stopped) return;
    for (const kind of kinds) {
      if (kind.after === decision.kind) alone(kind, follow(decision, kind));
    }
  }

  function lookAtDecision(id: string): void {
    const decision = journal
      .memory()
      .decisions()
      .find((one) => one.decision === id);
    if (decision) lookAt(decision);
  }

  journal.onUsable(() => {
    if (stopped) return;
    round++;
    dropTimers();
    forOwner.clear();
    lookedAt.clear();
    waitingForThing.clear();
    for (const begin of journal.memory().open()) {
      const kind = byName.get(begin.kind);
      if (kind && !underWay.has(begin.act)) alone(kind, settle(begin, kind));
    }
    for (const decision of journal.memory().decisions()) lookAt(decision);
  });

  return {
    run: async (kind, input) => {
      if (stopped || journal.state() !== 'usable') return { begun: false, why: 'stopped' };
      const known = byName.get(kind.name);
      if (!known || known !== kind) return { begun: false, why: 'unknown kind' };
      return perform(known, input);
    },
    decide: (decision) => {
      if (stopped || !write(decision)) return false;
      lookAt(decision);
      return true;
    },
    question: (question, session, state) => write({ entry: 'question', question, session, state }),
    attempt: (on, session) =>
      write({ entry: 'attempt', on, ...(session !== undefined && { session }) }),
    waitingForOwner: () =>
      journal
        .memory()
        .open()
        .filter(({ act }) => forOwner.has(act)),
    answerOf: (act, happened) =>
      forOwner.has(act) && finish(act, { outcome: happened ? 'done' : 'interrupted', by: 'owner' }),
    seen: (act, { happened, found }) => {
      const last = journal.memory().lastSaid(act);
      if (last === undefined || last === happened) return;
      write({ entry: 'world', act, happened, ...(found && { found }) });
    },
    stop: () => {
      stopped = true;
      round++;
      dropTimers();
      waitingForThing.clear();
    },
  };
}
