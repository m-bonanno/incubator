import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ActFor, Begin, Decision, Said, Thing } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActs, QUIET_MS, type ActKind, type Acts, type Asked, type Did } from './acts.ts';
import { begin, COMMIT, end, id, kinds, thing, yes } from './fixtures/entries.ts';
import { createJournal, realFiles, type Files, type Journal } from './journal.ts';

interface Input {
  readonly on: Thing;
  readonly decision?: string;
}

/** The made-up world: outside the engine, it counts what was done and answers what it is told to. */
let world: {
  done: { kind: string; act: string; decision: string | undefined }[];
  asked: string[];
  meant: { kind: string; decision: string; acts: readonly ActFor[] }[];
  doing: (kind: string, act: string) => Did | Promise<Did>;
  asks: (begin: Begin) => Asked | Promise<Asked>;
  means: (kind: string, acts: readonly ActFor[]) => Meant | Promise<Meant>;
};
type Meant = boolean | 'never' | 'unreachable';

const promised = <T>(answer: T | Promise<T>): Promise<T> => Promise.resolve(answer);
const atOnce = (): never => {
  throw new Error('a made-up message');
};
const happened = (act: string) => world.done.some((one) => one.act === act);
const count = (decision: string, kind = 'first') =>
  world.done.filter((one) => one.decision === decision && one.kind === kind).length;

function kindOf(name: string, after?: string): ActKind<Input> {
  return {
    name,
    on: (input) => input.on,
    do: (input, act) => {
      world.done.push({ kind: name, act, decision: input.decision });
      return promised(world.doing(name, act));
    },
    ask: (begun) => {
      world.asked.push(begun.act);
      return promised(world.asks(begun));
    },
    ...(after === undefined
      ? {}
      : {
          after,
          inputOf: ({ on, decision }: Decision) => ({ on, decision }),
          stillMeant: ({ decision }: Decision, acts: readonly ActFor[]) => {
            world.meant.push({ kind: name, decision, acts });
            return promised(world.means(name, acts));
          },
        }),
  };
}

let dataDir: string;
let full: boolean;
let running: Engine[];
let log: string[];

interface Engine {
  readonly journal: Journal;
  readonly acts: Acts;
  readonly stop: () => Promise<void>;
}

const files: Files = {
  ...realFiles,
  // Proven in the tests of the journal, and slow.
  flush: () => undefined,
  write: (...args) => {
    if (full) throw Object.assign(new Error('a made-up message'), { code: 'ENOSPC' });
    return realFiles.write(...args);
  },
};

const first = kindOf('first');
const second = kindOf('second');
const firstAfterYes = kindOf('first', 'yes');
const secondAfterYes = kindOf('second', 'yes');

async function start(
  given: readonly ActKind<Input>[] = [first, second],
  more: Partial<Parameters<typeof createJournal>[0]> = {},
): Promise<Engine> {
  const say = (line: string) => log.push(line);
  const lead = { release: () => Promise.resolve() };
  const takeLead = () => Promise.resolve(lead);
  const journal = createJournal({ dataDir, kinds, files, takeLead, log: say, ...more });
  const acts = createActs({ journal, kinds: given, log: say });
  await journal.start();
  const engine: Engine = {
    journal,
    acts,
    stop: async () => {
      acts.stop();
      await journal.stop();
    },
  };
  running.push(engine);
  await later(0);
  return engine;
}

const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const bytes = () => readFileSync(join(dataDir, 'journal.jsonl'), 'latin1');
const entries = () =>
  bytes()
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as Said);
const kindsOfEntries = () => entries().map(({ entry }) => entry);
const never = () => new Promise<never>(() => undefined);

/** A journal as an engine that was killed left it. */
async function left(...said: readonly Said[]): Promise<void> {
  const engine = await start([]);
  for (const one of said) expect(engine.journal.write(one).written).toBe(true);
  await engine.stop();
}

beforeEach(() => {
  vi.useFakeTimers();
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-acts-'));
  full = false;
  running = [];
  log = [];
  world = {
    done: [],
    asked: [],
    meant: [],
    doing: () => ({ outcome: 'done' }),
    asks: ({ act }) => ({ happened: happened(act) }),
    means: () => true,
  };
});

afterEach(async () => {
  await Promise.all(running.map((engine) => engine.stop()));
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('an act', () => {
  it('is written and flushed before it is done', async () => {
    const seen: string[] = [];
    const engine = await start([first], {
      files: {
        ...files,
        flush: () => {
          seen.push(`flushed, ${String(world.done.length)} done`);
        },
      },
    });
    world.doing = (_, act) => {
      seen.push('done');
      expect(engine.journal.memory().open()).toMatchObject([{ act }]);
      expect(bytes()).toContain(act);
      return { outcome: 'done', found: { pull: 7 } };
    };
    const ran = await engine.acts.run(first, { on: thing() });
    expect(ran).toMatchObject({ begun: true, ended: 'done' });
    expect(seen.filter((one, i) => one !== seen[i - 1])).toEqual([
      'flushed, 0 done',
      'done',
      'flushed, 1 done',
    ]);
    expect(entries().at(-1)).toMatchObject({ outcome: 'done', by: 'program', found: { pull: 7 } });
  });

  it('that failed says why', async () => {
    const { acts } = await start();
    world.doing = () => ({ outcome: 'failed', reason: 'moved' });
    expect(await acts.run(first, { on: thing() })).toMatchObject({ ended: 'failed' });
    expect(entries().at(-1)).toMatchObject({ outcome: 'failed', by: 'program', reason: 'moved' });
  });

  it('is not done when its beginning cannot be written', async () => {
    const { acts } = await start();
    full = true;
    expect(await acts.run(first, { on: thing() })).toEqual({ begun: false, why: 'not written' });
    expect(await acts.run(first, { on: thing() })).toEqual({ begun: false, why: 'stopped' });
    expect(world.done).toEqual([]);
  });

  it('is not done when its kind was not given', async () => {
    const { acts } = await start([first]);
    expect(await acts.run(second, { on: thing() })).toEqual({ begun: false, why: 'unknown kind' });
    expect(world.done).toEqual([]);
  });

  it('is the only one on its thing', async () => {
    const { acts } = await start();
    const answer = Promise.withResolvers<Did>();
    world.doing = () => answer.promise;
    const one = acts.run(first, { on: thing() });
    expect(await acts.run(second, { on: thing() })).toEqual({ begun: false, why: 'busy' });
    world.doing = () => ({ outcome: 'done' });
    expect(await acts.run(first, { on: thing(8) })).toMatchObject({ ended: 'done' });
    answer.resolve({ outcome: 'done' });
    expect(await one).toMatchObject({ ended: 'done' });
    expect(await acts.run(second, { on: thing() })).toMatchObject({ ended: 'done' });
    expect(world.done).toHaveLength(3);
  });

  it.each(['on', 'do', 'ask'] as const)('is refused with a kind that lacks "%s"', async (part) => {
    const { journal } = await start();
    const lacking = { ...first, [part]: undefined };
    expect(() => createActs({ journal, kinds: [lacking] })).toThrow(
      `the act "first" does not say "${part}"`,
    );
    expect(world.done).toEqual([]);
  });

  it.each(['inputOf', 'stillMeant'] as const)(
    'that follows a decision is refused without "%s"',
    async (part) => {
      const { journal } = await start();
      const lacking = { ...firstAfterYes, [part]: undefined };
      expect(() => createActs({ journal, kinds: [lacking] })).toThrow(part);
    },
  );

  it('tells who asked when what it made cannot be written, and stays open', async () => {
    const { acts, journal } = await start();
    const found = { title: 'A made-up title' } as object;
    world.doing = () => ({ outcome: 'done', found });
    await expect(acts.run(first, { on: thing() })).rejects.toThrow(/^entry refused: found$/);
    expect(journal.memory().open()).toHaveLength(1);
    expect(bytes()).not.toContain('made-up title');
  });

  it('begins no more once stopped', async () => {
    const { acts } = await start();
    acts.stop();
    expect(await acts.run(first, { on: thing() })).toEqual({ begun: false, why: 'stopped' });
  });
});

describe('an act whose end is not known', () => {
  it.each<[string, () => Did | Promise<Did>]>([
    ['has no clear answer', () => 'unclear'],
    ['throws', () => Promise.reject(new Error('a made-up message'))],
    ['throws at once', atOnce],
    [
      'runs out of time',
      () => new Promise((resolve) => setTimeout(resolve, 10_000, 'unclear' as const)),
    ],
  ])('is asked about, with no new start, when it %s', async (_, doing) => {
    const { acts, journal } = await start();
    world.doing = doing;
    const ran = acts.run(first, { on: thing() });
    await later(10_000);
    expect(await ran).toMatchObject({ begun: true, ended: 'open' });
    expect(journal.memory().open()).toEqual([]);
    expect(world.done).toHaveLength(1);
    expect(world.asked).toHaveLength(1);
    expect(entries().at(-1)).toMatchObject({ outcome: 'done', by: 'world' });
    expect(bytes()).not.toContain('made-up message');
  });

  it('is closed at the next start when it happened', async () => {
    await left(begin(1));
    world.asks = () => ({ happened: true, found: { pull: 9 } });
    const { journal } = await start();
    expect(journal.memory().open()).toEqual([]);
    expect(entries().at(-1)).toMatchObject({ outcome: 'done', by: 'world', found: { pull: 9 } });
  });

  it('is believed not to have happened only after the quiet', async () => {
    expect(QUIET_MS).toBe(30_000);
    await left(begin(1));
    const { acts, journal } = await start();
    await later(QUIET_MS - 1);
    expect(journal.memory().open()).toHaveLength(1);
    expect(await acts.run(first, { on: thing() })).toEqual({ begun: false, why: 'busy' });
    expect(await acts.run(first, { on: thing(8) })).toMatchObject({ ended: 'done' });
    await later(1);
    expect(journal.memory().open()).toEqual([]);
    expect(entries().at(-1)).toMatchObject({ outcome: 'interrupted', by: 'world' });
    expect(world.asked).toHaveLength(2);
    expect(await acts.run(first, { on: thing() })).toMatchObject({ ended: 'done' });
  });

  it.each([5_000, QUIET_MS - 1])('is not done again when it ends after %i ms', async (ms) => {
    await left(yes(2), { ...begin(1), for: id(2) });
    setTimeout(() => world.done.push({ kind: 'first', act: id(1), decision: id(2) }), ms);
    const { journal } = await start([firstAfterYes]);
    await later(QUIET_MS * 3);
    expect(count(id(2))).toBe(1);
    expect(journal.memory().open()).toEqual([]);
    expect(world.asked).toHaveLength(2);
  });

  it('is asked about again while what does it still runs, and the quiet begins after', async () => {
    await left(begin(1));
    let still = true;
    world.asks = () => (still ? 'running' : { happened: false });
    const { journal } = await start();
    await later(60_000);
    still = false;
    await later(QUIET_MS - 1_000);
    expect(journal.memory().open()).toHaveLength(1);
    await later(5_000);
    expect(journal.memory().open()).toEqual([]);
  });

  it('has the whole quiet also when the journal comes back as what does it ends', async () => {
    await left(begin(1));
    world.asks = () => 'running';
    const { acts, journal } = await start();
    await later(10 * QUIET_MS);
    full = true;
    expect(await acts.run(first, { on: thing(8) })).toMatchObject({ why: 'not written' });
    full = false;
    world.asks = () => ({ happened: false });
    expect(await journal.retry()).toBe(true);
    await later(QUIET_MS - 1_000);
    expect(journal.memory().open()).toHaveLength(1);
    await later(1_000);
    expect(journal.memory().open()).toEqual([]);
  });

  it('is asked about less and less while what does it goes on', async () => {
    await left(begin(1));
    world.asks = () => 'running';
    await start();
    await later(10_000);
    // After 1, 2, 4 and 8 seconds, and so on up to a minute.
    expect(world.asked).toHaveLength(4);
    await later(60 * 60_000);
    expect(world.asked.length).toBeGreaterThan(50);
    expect(world.asked.length).toBeLessThan(70);
  });

  it.each<[string, () => Asked | Promise<Asked>]>([
    ['cannot be reached', () => 'unreachable'],
    ['throws', () => Promise.reject(new Error('a made-up message'))],
  ])('waits while the world %s, and only its thing with it', async (_, asks) => {
    await left(begin(1));
    const wasAsked = world.asks;
    world.asks = asks;
    const { acts, journal } = await start();
    await later(4_999);
    expect(world.asked).toHaveLength(1);
    await later(1);
    expect(world.asked).toHaveLength(2);
    // Then after 10, 20, 40, 60, 60 seconds and so on.
    await later(190_000);
    expect(world.asked).toHaveLength(7);
    expect(await acts.run(first, { on: thing() })).toEqual({ begun: false, why: 'busy' });
    expect(await acts.run(first, { on: thing(8) })).toMatchObject({ ended: 'done' });
    world.asks = wasAsked;
    await later(60_000);
    expect(journal.memory().open()).toEqual([]);
  });

  it('is asked about alone when another had ended', async () => {
    const other = { repository: 7654321, what: 'pull', id: 7 } as const;
    await left(begin(1), begin(2, other), end(1));
    await start();
    expect(world.asked).toEqual([id(2)]);
  });

  it('is settled by one asking, also when the journal comes back while it waits', async () => {
    await left(begin(1));
    const answers: ((asked: Asked) => void)[] = [];
    world.asks = () => new Promise((resolve) => answers.push(resolve));
    const { acts, journal } = await start();
    for (let time = 0; time < 2; time++) {
      full = true;
      expect(await acts.run(first, { on: thing(8) })).toMatchObject({ why: 'not written' });
      full = false;
      expect(await journal.retry()).toBe(true);
    }
    expect(answers).toHaveLength(3);
    for (const answer of answers) answer({ happened: true });
    await later(QUIET_MS);
    expect(kindsOfEntries()).toEqual(['begin', 'end']);
    await journal.stop();
    expect((await start()).journal.state()).toBe('usable');
  });
});

describe('an act that the world cannot tell', () => {
  beforeEach(async () => {
    await left(yes(2), { ...begin(1), for: id(2) });
    world.asks = () => 'cannot tell';
  });

  it('waits for the owner, but only after the quiet', async () => {
    const { acts } = await start();
    await later(QUIET_MS - 1);
    expect(acts.waitingForOwner()).toEqual([]);
    expect(acts.answerOf(id(1), false)).toBe(false);
    await later(1);
    expect(acts.waitingForOwner()).toMatchObject([{ act: id(1) }]);
  });

  it('is closed without the owner when the world tells meanwhile', async () => {
    const { acts, journal } = await start();
    world.asks = () => ({ happened: true });
    await later(QUIET_MS);
    expect(acts.waitingForOwner()).toEqual([]);
    expect(journal.memory().open()).toEqual([]);
  });

  it('is never done again by itself', async () => {
    for (let time = 0; time < 3; time++) {
      const engine = await start([firstAfterYes]);
      await later(QUIET_MS * 10);
      expect(engine.acts.waitingForOwner()).toHaveLength(1);
      expect(await engine.acts.run(first, { on: thing() })).toMatchObject({ begun: false });
      await engine.stop();
    }
    expect(world.done).toEqual([]);
  });

  it.each([
    [true, 'done'],
    [false, 'interrupted'],
  ])('is closed by the owner, who says: happened %s', async (answer, outcome) => {
    const engine = await start();
    await later(QUIET_MS);
    expect(engine.acts.answerOf(id(1), answer)).toBe(true);
    expect(engine.acts.waitingForOwner()).toEqual([]);
    expect(engine.acts.answerOf(id(1), answer)).toBe(false);
    expect(entries().at(-1)).toMatchObject({ outcome, by: 'owner' });
    await engine.stop();
    const { acts, journal } = await start();
    expect(journal.memory().open()).toEqual([]);
    expect(await acts.run(first, { on: thing() })).toMatchObject({ ended: 'done' });
  });

  it("still waits when the owner's answer cannot be written", async () => {
    const { acts, journal } = await start();
    await later(QUIET_MS);
    full = true;
    expect(acts.answerOf(id(1), true)).toBe(false);
    full = false;
    expect(await journal.retry()).toBe(true);
    await later(0);
    expect(acts.waitingForOwner()).toHaveLength(1);
    expect(acts.answerOf(id(1), true)).toBe(true);
  });
});

describe('an act whose end cannot be written', () => {
  it('is not told as not done, and is closed once the disk works, with no new start', async () => {
    const { acts, journal } = await start();
    world.doing = () => {
      full = true;
      return { outcome: 'done' };
    };
    expect(await acts.run(first, { on: thing() })).toMatchObject({ begun: true, ended: 'open' });
    full = false;
    await later(30_000);
    expect(journal.state()).toBe('usable');
    expect(journal.memory().open()).toEqual([]);
    expect(world.done).toHaveLength(1);
    world.doing = () => ({ outcome: 'done' });
    expect(await acts.run(first, { on: thing() })).toMatchObject({ ended: 'done' });
  });
});

describe('a decision', () => {
  it('is taken only once it is written', async () => {
    const { acts, journal } = await start([firstAfterYes]);
    full = true;
    expect(acts.decide(yes(1))).toBe(false);
    full = false;
    expect(await journal.retry()).toBe(true);
    await later(0);
    expect(journal.memory().decisions()).toEqual([]);
    expect(world.done).toEqual([]);
    expect(acts.decide(yes(1))).toBe(true);
    await later(0);
    expect(count(id(1))).toBe(1);
    expect(entries()).toMatchObject([yes(1), { entry: 'begin', for: id(1) }, { outcome: 'done' }]);
  });

  it('is followed by its act once, however many starts come after', async () => {
    await left(yes(1));
    for (let time = 0; time < 3; time++) {
      const engine = await start([firstAfterYes]);
      await later(QUIET_MS);
      await engine.stop();
    }
    expect(count(id(1))).toBe(1);
  });

  it('is followed again by an act that was interrupted', async () => {
    await left(yes(1), { ...begin(2), for: id(1) }, { ...end(2), outcome: 'interrupted' });
    await start([firstAfterYes]);
    expect(count(id(1))).toBe(1);
  });

  it('is not followed again by an act that failed', async () => {
    await left(yes(1));
    world.doing = () => ({ outcome: 'failed', reason: 'refused' });
    const engine = await start([firstAfterYes]);
    await engine.stop();
    await start([firstAfterYes]);
    expect(count(id(1))).toBe(1);
  });

  it('is not forgotten when the beginning of its act could not be written', async () => {
    const { acts, journal } = await start([firstAfterYes]);
    world.means = () => {
      full = true;
      return true;
    };
    acts.decide(yes(1));
    await later(0);
    expect(journal.state()).toBe('unavailable');
    world.means = () => true;
    full = false;
    await later(30_000);
    expect(count(id(1))).toBe(1);
  });

  it('is not forgotten when its thing was busy', async () => {
    const { acts } = await start([firstAfterYes, second]);
    const answer = Promise.withResolvers<Did>();
    world.doing = (kind) => (kind === 'second' ? answer.promise : { outcome: 'done' });
    const other = acts.run(second, { on: thing() });
    acts.decide(yes(1));
    await later(QUIET_MS);
    expect(count(id(1))).toBe(0);
    answer.resolve({ outcome: 'done' });
    await other;
    await later(0);
    expect(count(id(1))).toBe(1);
  });

  it('is not forgotten when its thing is freed as it is found busy', async () => {
    const { acts } = await start([firstAfterYes, second]);
    for (let steps = 0; steps < 12; steps++) {
      const on = thing(100 + steps);
      const did = Promise.withResolvers<Did>();
      const meant = Promise.withResolvers<Meant>();
      world.doing = (kind) => (kind === 'second' ? did.promise : { outcome: 'done' });
      world.means = () => meant.promise;
      const other = acts.run(second, { on });
      acts.decide(yes(100 + steps, on));
      await later(0);
      meant.resolve(true);
      for (let step = 0; step < steps; step++) await Promise.resolve();
      did.resolve({ outcome: 'done' });
      await other;
      await later(0);
      expect([steps, count(id(100 + steps))]).toEqual([steps, 1]);
    }
  });

  it('that waits for its thing begins nothing once stopped', async () => {
    const { acts } = await start([firstAfterYes, second]);
    const answer = Promise.withResolvers<Did>();
    world.doing = (kind) => (kind === 'second' ? answer.promise : { outcome: 'done' });
    const other = acts.run(second, { on: thing() });
    acts.decide(yes(1));
    await later(0);
    acts.stop();
    answer.resolve({ outcome: 'done' });
    await other;
    await later(0);
    expect(count(id(1))).toBe(0);
  });

  it('waits while it cannot be known whether it still holds, also after a new start', async () => {
    world.means = () => 'unreachable';
    const engine = await start([firstAfterYes]);
    engine.acts.decide(yes(1));
    await later(5_000);
    expect(world.meant).toHaveLength(2);
    await engine.stop();
    world.means = () => Promise.reject(new Error('a made-up message'));
    await start([firstAfterYes]);
    await later(4_999);
    expect(count(id(1))).toBe(0);
    world.means = () => true;
    await later(1);
    expect(count(id(1))).toBe(1);
  });

  it('is not followed when it does not hold now, and is asked about at the next start', async () => {
    await left(yes(1));
    world.means = () => false;
    const engine = await start([firstAfterYes]);
    await later(QUIET_MS);
    expect(world.meant).toHaveLength(1);
    await engine.stop();
    world.means = () => true;
    await start([firstAfterYes]);
    expect(count(id(1))).toBe(1);
  });

  it('that can never hold again is closed, and is not asked about any more', async () => {
    await left(yes(1));
    world.means = () => 'never';
    for (let time = 0; time < 3; time++) await (await start([firstAfterYes])).stop();
    expect(world.meant).toHaveLength(1);
    expect(world.done).toEqual([]);
    expect(kindsOfEntries()).toEqual(['decision', 'void']);
  });

  it('is asked about when its own act ends, not when any other does', async () => {
    const { acts } = await start([firstAfterYes, second]);
    world.means = () => false;
    acts.decide(yes(1));
    await later(0);
    for (let n = 10; n < 20; n++) await acts.run(second, { on: thing(n) });
    await later(0);
    expect(world.meant).toHaveLength(1);
  });

  it('is followed by one act of each kind, and the second reads what the first made', async () => {
    const update = { outcome: 'done', found: { commit: 'b2'.repeat(20) } } as const;
    world.means = (kind, acts) =>
      kind === 'first' ? true : acts.some(({ found }) => found?.commit === update.found.commit);
    world.doing = (kind) => (kind === 'first' ? update : never());
    await left(yes(1));
    const engine = await start([firstAfterYes, secondAfterYes]);
    await later(0);
    expect([count(id(1)), count(id(1), 'second')]).toEqual([1, 1]);
    await engine.stop();
  });

  it('is followed by the second alone when it was stopped between the two', async () => {
    await left(
      yes(1),
      { ...begin(2), for: id(1) },
      { ...end(2), found: { commit: 'b2'.repeat(20) } },
    );
    world.means = (kind, acts) => kind === 'second' && acts[0]?.found?.commit !== COMMIT;
    const engine = await start([firstAfterYes, secondAfterYes]);
    await engine.stop();
    await start([firstAfterYes, secondAfterYes]);
    expect([count(id(1)), count(id(1), 'second')]).toEqual([0, 1]);
  });

  it('that changes while it is asked about is asked about again', async () => {
    const answers: ((meant: Meant) => void)[] = [];
    world.means = (kind) =>
      kind === 'first' || new Promise<Meant>((resolve) => answers.push(resolve));
    const { acts } = await start([firstAfterYes, secondAfterYes]);
    acts.decide(yes(1));
    await later(0);
    expect(count(id(1))).toBe(1);
    // Asked before the first act had ended, so its answer is an old one.
    answers[0]?.(false);
    await later(0);
    expect(answers).toHaveLength(2);
    answers[1]?.(true);
    await later(0);
    expect(count(id(1), 'second')).toBe(1);
  });
});

describe('what the world says for another reason', () => {
  it.each([
    ['done against "no"', end(1), false],
    ['failed against "it happened"', { ...end(1), outcome: 'failed', reason: 'refused' }, true],
  ] as const)('is taken and written, and nothing is done: %s', async (_, ended, answer) => {
    await left(yes(2), { ...begin(1), for: id(2) }, ended);
    const { acts, journal } = await start([firstAfterYes]);
    await later(QUIET_MS);
    expect(world.asked).toEqual([]);
    const was = bytes();
    acts.seen(id(1), { happened: answer });
    acts.seen(id(1), { happened: answer });
    await later(QUIET_MS);
    expect(bytes().startsWith(was)).toBe(true);
    expect(kindsOfEntries()).toEqual(['decision', 'begin', 'end', 'world']);
    expect(journal.memory().lastSaid(id(1))).toBe(answer);
    expect(world.done).toEqual([]);
  });

  it('writes nothing when it agrees, or for an act that is open or not known', async () => {
    await left(begin(1), end(1), begin(3, thing(3)));
    world.asks = never;
    const { acts } = await start();
    const was = bytes();
    acts.seen(id(1), { happened: true });
    acts.seen(id(3), { happened: true });
    acts.seen(id(4), { happened: true });
    expect(bytes()).toBe(was);
  });

  it('stops an act that was about to be done again, also if it is gone later', async () => {
    await left(yes(2), { ...begin(1), for: id(2) }, { ...end(1), outcome: 'interrupted' });
    const answer = Promise.withResolvers<Meant>();
    world.means = () => answer.promise;
    const engine = await start([firstAfterYes]);
    engine.acts.seen(id(1), { happened: true, found: { issue: 5 } });
    engine.acts.seen(id(1), { happened: false });
    answer.resolve(true);
    await later(QUIET_MS);
    await engine.stop();
    await start([firstAfterYes]);
    expect(world.done).toEqual([]);
  });
});

describe('a journal set aside while something is under way', () => {
  /** The disk fails, the file is damaged meanwhile, and the owner begins a new journal. */
  async function setAside({ acts, journal }: Engine): Promise<void> {
    full = true;
    expect(acts.decide(yes(99))).toBe(false);
    full = false;
    const file = realFiles.open(join(dataDir, 'journal.jsonl'), 2);
    realFiles.write(file, Buffer.from('x'), 0, 1, 20);
    realFiles.close(file);
    expect(await journal.retry()).toBe(false);
    expect(journal.setAside()).toBe(true);
    await later(0);
  }

  it('takes no answer about an act of the old one', async () => {
    await left(begin(1));
    const asked = Promise.withResolvers<Asked>();
    const did = Promise.withResolvers<Did>();
    world.asks = () => asked.promise;
    world.doing = () => did.promise;
    const engine = await start();
    const ran = engine.acts.run(first, { on: thing(8) });
    await setAside(engine);
    expect(await engine.acts.run(second, { on: thing(8) })).toEqual({ begun: false, why: 'busy' });
    asked.resolve({ happened: true });
    did.resolve({ outcome: 'done' });
    expect(await ran).toMatchObject({ ended: 'open' });
    await later(QUIET_MS);
    expect(engine.journal.memory().open()).toEqual([]);
    world.doing = () => ({ outcome: 'done' });
    expect(await engine.acts.run(first, { on: thing(8) })).toMatchObject({ ended: 'done' });
    expect(kindsOfEntries()).toEqual(['begin', 'end']);
  });

  it('begins nothing for a yes of the old one', async () => {
    await left(yes(1));
    const answer = Promise.withResolvers<Meant>();
    world.means = () => answer.promise;
    const engine = await start([firstAfterYes]);
    await setAside(engine);
    answer.resolve(true);
    await later(QUIET_MS);
    expect(world.done).toEqual([]);
  });
});

describe('a question and an attempt', () => {
  it('are kept, and are told as written only when they are', async () => {
    const engine = await start();
    const task: Thing = { repository: 1234567, what: 'task', id: id(5) };
    expect(engine.acts.question(id(1), id(4), 'open')).toBe(true);
    expect(engine.acts.question(id(2), id(4), 'open')).toBe(true);
    expect(engine.acts.question(id(2), id(4), 'closed')).toBe(true);
    expect(engine.acts.attempt(task)).toBe(true);
    expect(engine.acts.attempt(task, id(4))).toBe(true);
    await engine.stop();
    const { acts, journal } = await start();
    expect(journal.memory().questions()).toMatchObject([{ question: id(1), session: id(4) }]);
    expect(journal.memory().attempts(task)).toBe(2);
    full = true;
    expect(acts.question(id(1), id(4), 'closed')).toBe(false);
    expect(acts.attempt(task)).toBe(false);
  });
});

describe('a kind of act at fault', () => {
  it('stops no other, and the log has its name only', async () => {
    await left(yes(1), yes(3, thing(3)), begin(2, thing(8)));
    world.asks = () => ({ happened: true, found: { title: 'A made-up title' } as object });
    const faulty: ActKind<Input> = {
      ...firstAfterYes,
      inputOf: ({ on, decision }) => {
        if (decision === id(1)) throw new Error('a made-up message');
        return { on, decision };
      },
    };
    await start([faulty]);
    expect(count(id(3))).toBe(1);
    expect(log).toEqual(['act at fault: first', 'act at fault: first']);
  });
});
