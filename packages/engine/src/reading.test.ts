import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import { GhFailure, type Answer } from './gh.ts';
import { nodeIdOf, repository } from './fixtures/made-up-github.ts';
import type { Spent } from './rate.ts';
import type { ReadMerged } from './read-merged.ts';
import { noWatch } from './fixtures/no-watch.ts';
import { createReading, type Reading } from './reading.ts';

const START = Date.UTC(2026, 11, 31, 12);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LIMIT = 5000;

/** GitHub with a clock and a limit: each read takes a second and costs two points. */
function pretendGitHub() {
  const asked: { readonly id: string; readonly at: number }[] = [];
  const github = {
    asked,
    remaining: LIMIT,
    resetsAt: START + HOUR,
    failure: undefined as Error | undefined,
    /** Those that GitHub does not find. */
    gone: new Set<string>(),
    names: new Map<string, string>(),
    times: (id: number) => asked.filter((one) => one.id === nodeIdOf(id)).length,
    fetch: () => Promise.reject(new Error('not asked')),
    close: vi.fn(),
    async ask(call: Call): Promise<Answer> {
      const { variables } = JSON.parse(call.input ?? '') as { variables: { id: string } };
      const { id } = variables;
      asked.push({ id, at: Date.now() });
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      if (github.failure) throw github.failure;
      if (github.gone.has(id)) throw new GhFailure('not found');
      while (Date.now() >= github.resetsAt) {
        github.resetsAt += HOUR;
        github.remaining = LIMIT;
      }
      github.remaining -= 2;
      const number = Number(id.slice(2));
      const name = github.names.get(id) ?? `acme/made-up-${String(number)}`;
      const reply = repository({ id: number, name, open: { issues: ['An issue'] } })[`open ${id}`];
      const { data } = structuredClone(reply?.body) as { data: object };
      const { remaining, resetsAt } = github;
      const resetAt = new Date(resetsAt).toISOString();
      const rateLimit = { cost: 2, remaining, limit: LIMIT, resetAt };
      return { status: 200, headers: new Map(), body: { data: { ...data, rateLimit } } };
    },
  };
  return github;
}

const some = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ id: at + 1, nodeId: nodeIdOf(at + 1) }));

let github: ReturnType<typeof pretendGitHub>;
let added: { id: number; nodeId: string }[];
let reading: Reading;
const rules = vi.fn<(one: { readonly id: number }) => Promise<Spent>>();
const merged = vi.fn<Parameters<typeof createReading>[4]>();

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  github = pretendGitHub();
  added = some(3);
  rules.mockReset().mockResolvedValue({});
  merged.mockReset().mockResolvedValue({ list: [], versions: {}, rate: undefined });
  reading = createReading(github, () => added, rules, noWatch, merged);
});
afterEach(() => {
  reading.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const pass = (time: number) => vi.advanceTimersByTimeAsync(time);
const readAt = (id: number) => reading.of(id).open?.readAt;

describe('the issues that wait', () => {
  it('are asked for with what is open in their repository, and told each time', async () => {
    const asked = vi.fn<(repository: number) => void>();
    const told = vi.fn();
    const watch = {
      ask(repository: number) {
        asked(repository);
        return { ids: ['I_1'], told };
      },
    };
    const ask = vi.spyOn(github, 'ask');
    reading = createReading(github, () => some(1), rules, watch, merged);
    reading.start();
    expect(asked.mock.calls).toEqual([[1]]);
    expect(told).not.toHaveBeenCalled();
    await pass(MINUTE + 2_000);
    expect(asked).toHaveBeenCalledTimes(2);
    expect(told.mock.calls).toEqual([[[]], [[]]]);
    expect(ask.mock.calls[0]?.[0].input).toContain('"next":["I_1"]');
  });
});

describe('the rhythm of the reads', () => {
  it('reads nothing before it is started', async () => {
    reading.wake();
    await pass(5 * MINUTE);
    expect(github.asked).toEqual([]);
  });

  it('reads every repository at once, then each minute, one at a time', async () => {
    reading.start();
    await pass(3_000);
    expect(github.asked.map(({ at }) => at - START)).toEqual([0, 1_000, 2_000]);
    expect(readAt(1)).toBe(START + 1_000);
    await pass(10 * MINUTE - 4_000);
    expect([1, 2, 3].map((id) => github.times(id))).toEqual([10, 10, 10]);
  });

  it.each([1, 3, 10, 40])(
    'takes at most a quarter of the limit in any hour, with %i repositories',
    async (count) => {
      added = some(count);
      reading.start();
      await pass(3 * HOUR);
      const times = github.asked.map(({ at }) => at);
      const most = Math.max(
        ...times.map((from) => times.filter((at) => at >= from && at < from + HOUR).length),
      );
      expect(most * 2).toBeLessThanOrEqual(LIMIT / 4);
      const each = added.map(({ id }) => github.times(id));
      expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(1);
      expect(Math.min(...each)).toBeGreaterThan(count <= 3 ? 175 : 30);
    },
  );

  it('rests when less than a fifth is left, whoever used it, and begins again after', async () => {
    reading.start();
    await pass(10_000);
    github.remaining = LIMIT / 5;
    await pass(MINUTE);
    const before = github.asked.length;
    expect(reading.restsUntil()).toBe(START + HOUR);
    await pass(HOUR - 2 * MINUTE);
    expect(github.asked).toHaveLength(before);
    expect(readAt(1)).toBeGreaterThan(START);
    await pass(2 * MINUTE);
    expect(github.asked.length).toBeGreaterThan(before);
    expect(reading.restsUntil()).toBeUndefined();
  });

  it('asks nothing before the time that GitHub gives with a limit', async () => {
    reading.start();
    await pass(10_000);
    const until = START + 20 * MINUTE;
    github.failure = new GhFailure('limit', until);
    await pass(MINUTE);
    const before = github.asked.length;
    expect(reading.failure()).toEqual({ kind: 'limit', until });
    github.failure = undefined;
    await pass(until - Date.now() - 1);
    expect(github.asked).toHaveLength(before);
    await pass(5_000);
    expect(github.asked.length).toBeGreaterThan(before);
    expect(reading.failure()).toBeUndefined();
  });

  it.each([
    ['is already past', START - HOUR, 5],
    ['is years away', START + 5 * 365 * 24 * HOUR, 1],
  ])('waits from a minute to an hour with a limit whose end %s', async (_, until, tries) => {
    added = some(1);
    github.failure = new GhFailure('limit', until);
    reading.start();
    await pass(5 * MINUTE);
    expect(github.asked).toHaveLength(tries);
    github.failure = undefined;
    await pass(HOUR);
    expect(reading.failure()).toBeUndefined();
  });

  it.each([-24 * HOUR, 24 * HOUR])(
    'goes on each minute when the clock of the computer is moved by %i ms',
    async (change) => {
      added = some(1);
      reading.start();
      await pass(10_000);
      vi.setSystemTime(Date.now() + change);
      await pass(5 * MINUTE);
      expect(github.asked).toHaveLength(6);
    },
  );

  it('ends when it is stopped, during a read too', async () => {
    reading.start();
    await pass(500);
    reading.stop();
    await pass(5 * MINUTE);
    expect(github.asked).toHaveLength(1);
  });
});

describe('a repository that is added or taken off', () => {
  it('is read at once, and the others at their time', async () => {
    added = some(1);
    reading.start();
    await pass(10_000);
    added = some(2);
    reading.wake();
    await pass(1_000);
    expect(readAt(2)).toBe(START + 11_000);
    expect(github.times(1)).toBe(1);
    await pass(MINUTE);
    expect(github.times(1)).toBe(2);
  });

  it('is read after the others when they are being read', async () => {
    reading.start();
    await pass(500);
    added = some(4);
    reading.wake();
    await pass(4_000);
    expect(github.asked.map(({ id }) => id)).toEqual(['R_1', 'R_2', 'R_3', 'R_4']);
  });

  it('is forgotten, also when it is taken off while it is read', async () => {
    reading.start();
    await pass(1_500);
    added = [];
    reading.wake();
    await pass(MINUTE);
    expect(reading.of(1)).toEqual({});
    expect(reading.of(2)).toEqual({});
  });
});

describe('what was merged', () => {
  const one: ReadMerged = {
    ...{ number: 1, title: 'made up', url: 'made-up', commit: 'a', at: START },
    ...{ runs: [], whole: true, versionKnown: true },
  };

  it('is told together with what is open, so that no pull request is in neither', async () => {
    const late = (list: readonly ReadMerged[]) =>
      merged.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return { list, versions: {}, rate: undefined };
      });
    added = some(1);
    late([]);
    reading.start();
    await pass(1_200);
    // At the start nothing is there yet: what is open is told at once.
    expect(readAt(1)).toBe(START + 1_000);
    await pass(300);
    late([one]);
    await pass(MINUTE - 300);
    expect(reading.of(1)).toMatchObject({ open: { readAt: START + 1_000 }, merged: [] });
    await pass(500);
    expect(reading.of(1)).toMatchObject({
      ...{ open: { readAt: START + MINUTE + 1_000 }, merged: [one] },
    });
  });

  it('is read with what is open, and stays when a read fails', async () => {
    merged.mockResolvedValue({ list: [one], versions: {}, rate: undefined });
    reading.start();
    await pass(4_000);
    expect(reading.of(1)).toMatchObject({ open: { readAt: START + 1_000 }, merged: [one] });
    merged.mockRejectedValue(new GhFailure('unexpected'));
    await pass(MINUTE);
    expect(reading.of(1)).toMatchObject({ merged: [one], failure: { kind: 'unexpected' } });
    expect(readAt(1)).toBe(START + MINUTE + 1_000);
    merged.mockResolvedValue({ list: [], versions: {}, rate: undefined });
    await pass(MINUTE);
    expect(reading.of(1)).toMatchObject({ merged: [] });
    expect(reading.of(1)).not.toHaveProperty('failure');
  });

  it('makes the pauses longer by what it costs', async () => {
    added = some(40);
    const rate = { cost: 2, remaining: LIMIT, limit: LIMIT, resetsAt: START + HOUR };
    merged.mockResolvedValue({ list: [], versions: {}, rate });
    reading.start();
    await pass(3 * HOUR);
    const last = github.asked.filter(({ at }) => at >= START + 2 * HOUR);
    expect(last.length * 4).toBeLessThanOrEqual(LIMIT / 4);
  });

  it('can be read at once, for one that was changed here', async () => {
    reading.start();
    await pass(10_000);
    reading.readSoon(2);
    await pass(2_000);
    expect([1, 2, 3].map((id) => github.times(id))).toEqual([1, 2, 1]);
  });
});

describe('a read that fails', () => {
  it('keeps the last values with their time when there is no network, then goes on', async () => {
    reading.start();
    await pass(10_000);
    const before = readAt(1);
    github.failure = new GhFailure('no network');
    await pass(5 * MINUTE);
    expect(reading.failure()).toEqual({ kind: 'no network' });
    expect(readAt(1)).toBe(before);
    expect(reading.of(1).open?.issues.total).toBe(1);
    // One try a minute, not one for each repository.
    expect(github.asked).toHaveLength(3 + 5);

    github.failure = undefined;
    await pass(MINUTE + 5_000);
    expect(reading.failure()).toBeUndefined();
    expect(readAt(1)).toBeGreaterThan(before ?? 0);
  });

  it('says nothing of GitHub once no repository is left', async () => {
    github.failure = new GhFailure('no network');
    reading.start();
    await pass(5_000);
    added = [];
    reading.wake();
    expect(reading.failure()).toBeUndefined();
  });

  it('knows nothing of a repository that was never read', async () => {
    github.failure = new GhFailure('no network');
    reading.start();
    await pass(5_000);
    expect(reading.of(1)).toEqual({});
  });

  it('tells it of one repository alone, and reads the others', async () => {
    reading.start();
    await pass(10_000);
    github.gone.add('R_2');
    await pass(MINUTE);
    expect(reading.of(2)).toMatchObject({ failure: { kind: 'not found' }, open: { issues: {} } });
    expect(reading.of(1).failure).toBeUndefined();
    expect(readAt(3)).toBeGreaterThan(START + MINUTE);
    expect(reading.failure()).toBeUndefined();

    github.gone.clear();
    await pass(MINUTE);
    expect(reading.of(2).failure).toBeUndefined();
  });

  it('is not the end of the reads when an answer has another shape, and logs no word of it', async () => {
    const log = vi.spyOn(console, 'error').mockReturnValue(undefined);
    github.failure = new TypeError('A private title');
    reading.start();
    await pass(5_000);
    expect(reading.of(1)).toEqual({ failure: { kind: 'unexpected' } });
    expect(log.mock.calls.flat().join()).toContain('TypeError');
    expect(log.mock.calls.flat().join()).not.toContain('private');
    github.failure = undefined;
    await pass(MINUTE);
    expect(reading.of(1).open).toBeDefined();
  });
});

it('has the new name of a repository that was renamed', async () => {
  reading.start();
  await pass(5_000);
  github.names.set('R_1', 'acme/new-name');
  await pass(MINUTE);
  expect(reading.of(1).open?.name).toBe('acme/new-name');
});

describe('the rules of each repository', () => {
  let read: { readonly id: number; readonly at: number }[];
  const timesOf = (id: number) => read.filter((one) => one.id === id).map(({ at }) => at);
  /** GitHub's other limit: four points for each read of the rules. */
  const rest = (remaining = LIMIT): Spent => ({
    rest: { cost: 4, remaining, limit: LIMIT, resetsAt: START + HOUR },
  });
  let says: Spent | Error;

  beforeEach(() => {
    read = [];
    says = rest();
    rules.mockImplementation(async ({ id }) => {
      read.push({ id, at: Date.now() });
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      if (says instanceof Error) throw says;
      return says;
    });
  });

  it.each([1, 3, 9, 18])('of %i are read at the start, then within five minutes', async (count) => {
    added = some(count);
    reading.start();
    await pass(2 * HOUR);
    for (const { id } of added) {
      const times = timesOf(id);
      expect(times[0]).toBeLessThan(START + MINUTE);
      const pauses = times.slice(1).map((at, before) => at - (times[before] ?? 0));
      expect(Math.max(...pauses)).toBeLessThan(5 * MINUTE);
      expect(times.length).toBeLessThanOrEqual(2 * (count <= 8 ? 15 : 20) + 1);
    }
  });

  it('take at most a quarter of their limit in any hour, and each has its turn', async () => {
    added = some(60);
    reading.start();
    await pass(3 * HOUR);
    const times = read.map(({ at }) => at);
    const most = Math.max(
      ...times.map((from) => times.filter((at) => at >= from && at < from + HOUR).length),
    );
    expect(most * 4).toBeLessThanOrEqual(LIMIT / 4);
    const each = added.map(({ id }) => timesOf(id).length);
    expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(1);
    expect(Math.min(...each)).toBeGreaterThan(5);
  });

  it('rest when less than a fifth of their limit is left, and what is open goes on', async () => {
    says = rest(LIMIT / 5 - 1);
    added = some(1);
    reading.start();
    await pass(HOUR - MINUTE);
    expect(read).toHaveLength(1);
    expect(github.times(1)).toBeGreaterThan(50);
    expect(reading.restsUntil()).toBeUndefined();
    expect(reading.of(1).rulesNotRead).toBe(true);
    says = rest();
    await pass(3 * MINUTE);
    expect(read).toHaveLength(2);
    expect(reading.of(1)).not.toHaveProperty('rulesNotRead');
  });

  it('rest until the time that GitHub gives with their limit, and what is open goes on', async () => {
    says = new GhFailure('limit', START + HOUR);
    added = some(2);
    reading.start();
    await pass(HOUR - MINUTE);
    expect(read).toHaveLength(1);
    expect(github.times(1)).toBeGreaterThan(50);
    expect(reading.failure()).toBeUndefined();
    expect(reading.of(2).rulesNotRead).toBe(true);
    says = rest();
    await pass(3 * MINUTE);
    expect(read).toHaveLength(3);
    expect(reading.of(2)).not.toHaveProperty('rulesNotRead');
  });

  it('that cannot be read say so of that repository alone, until they are', async () => {
    rules.mockImplementation(({ id }) =>
      id === 1 ? Promise.reject(new GhFailure('unexpected')) : Promise.resolve({}),
    );
    reading.start();
    await pass(10_000);
    expect(reading.failure()).toBeUndefined();
    expect(reading.of(1)).toMatchObject({ rulesNotRead: true, open: { name: 'acme/made-up-1' } });
    expect(reading.of(1)).not.toHaveProperty('failure');
    expect(reading.of(2)).not.toHaveProperty('rulesNotRead');
    rules.mockResolvedValue({});
    await pass(5 * MINUTE);
    expect(reading.of(1)).not.toHaveProperty('rulesNotRead');
  });

  it('that find no network are tried again in a minute, like all the rest', async () => {
    says = new GhFailure('no network');
    added = some(1);
    reading.start();
    await pass(10_000);
    expect(reading.failure()).toEqual({ kind: 'no network' });
    says = rest();
    await pass(MINUTE);
    expect(reading.failure()).toBeUndefined();
    expect(read).toHaveLength(2);
  });

  it('are read no more after the stop', async () => {
    reading.start();
    await pass(3_500);
    reading.stop();
    await pass(HOUR);
    expect(read).toHaveLength(1);
  });
});
