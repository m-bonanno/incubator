import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { markOf } from './lead.ts';
import type { KeptRun, KeptRuns, Work } from './run-file.ts';
import { killChildren, startChild } from './fixtures/child.ts';
import { waitFor } from './fixtures/wait-for.ts';

// A whole work, twice, and each thing that is asked of a container is a process.
vi.setConfig({ testTimeout: 120_000 });

const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};
const session = join(import.meta.dirname, 'fixtures/pretend-issue.cjs');
const READY = 'ready: src/seed.test.ts src/seed.ts';
const READY_ASKED = `${READY} src/asked.ts`;
const COMMAND = /^(\/execute-plan-tasks \S+ 1\.\d|\/self-review|\/handover)/;
const PLAN = '/execute-plan-tasks /work/plan/12.PLAN.md';
const COMMANDS = [`${PLAN} 1.1`, `${PLAN} 1.2`, '/self-review', '/handover'];
const { trees } = createRequire(import.meta.url)('./fixtures/pretend-issue.cjs') as {
  trees: object;
};
/** The tests of the change as the review has left it, alone. */
const FIXED_TESTS = '4'.repeat(40);

/** The folder of the containers, and that of the data of the app. */
type Disk = readonly [string, string];

const folders: string[] = [];
const newFolder = () => {
  const folder = mkdtempSync(join(tmpdir(), 'monster-oven-runs-killed-'));
  folders.push(folder);
  return folder;
};
afterAll(async () => {
  await killChildren();
  for (const one of folders) rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

/** The names of containers and volumes are of their data folder: here they are those of the other. */
function copyOf([folder, dataDir]: Disk, [to, itsData]: Disk): void {
  const renamed = (text: string) =>
    text.replaceAll(markOf(dataDir).slice(0, 12), markOf(itsData).slice(0, 12));
  for (const name of readdirSync(join(folder, 'volumes')))
    cpSync(join(folder, 'volumes', name), join(to, 'volumes', renamed(name)));
  for (const name of ['calls.jsonl', 'heard.jsonl'])
    writeFileSync(join(to, name), renamed(readFileSync(join(folder, name), 'utf8')));
  const isData = (path: string) => !path.endsWith('.js');
  cpSync(dataDir, itsData, { recursive: true, filter: isData });
}

/** An engine with its containers, outside of it. `from`: with all that this one has on the disk. */
function world(says: object = {}, from?: { readonly disk: Disk }) {
  const [folder, dataDir] = [newFolder(), newFolder()];
  prepare(folder, dataDir);
  if (from) copyOf(from.disk, [folder, dataDir]);
  const red = { ['1'.repeat(40)]: ['test'], [FIXED_TESTS]: ['test'] };
  const trial = { only: { prints: FIXED_TESTS } };
  const all = { session, red, trees, trial, ...says };
  writeFileSync(join(folder, 'says.json'), JSON.stringify(all));
  if (!from) writeFileSync(join(folder, 'heard.jsonl'), '');
  const linesOf = (path: string) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as unknown);
  return {
    disk: [folder, dataDir] as Disk,
    start: (step = '', then = '') =>
      startChild('running-process.ts', dataDir, step, then, join(folder, 'heard.jsonl')),
    there: (kind: 'containers' | 'volumes') => readdirSync(join(folder, kind)),
    /** What was said to Claude, in the order, and with what volume. */
    heard: () => linesOf(join(folder, 'heard.jsonl')) as { of: string; text: string }[],
    /** How many times this copy of Claude was filled. */
    filled: (volume: string) =>
      (linesOf(join(folder, 'calls.jsonl')) as { args: string[] }[]).filter(
        ({ args }) => args.at(-1) === 'hand' && args.includes(`${volume}:/mine`),
      ).length,
    /** As it is on the disk. */
    run: () => {
      const kept = JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as KeptRuns;
      return kept.runs[0];
    },
    /** How many times the files were asked for, which is the first thing to send them. */
    weighed: () =>
      (linesOf(join(folder, 'calls.jsonl')) as { args: string[] }[]).filter(
        ({ args }) => args.at(-2) === 'outgoing',
      ).length,
    decided: (kind = 'start issue') =>
      linesOf(join(dataDir, 'journal.jsonl')).filter((line) =>
        JSON.stringify(line).includes(`"${kind}"`),
      ).length,
  };
}

type World = ReturnType<typeof world>;
/** The commands of the skills. What else Claude is told only goes on with them. */
const given = (one: World) => one.heard().flatMap(({ text }) => COMMAND.exec(text)?.[1] ?? []);
/** How many times each copy that Claude has worked in was filled: from then on never again. */
const fillsOf = (one: World) =>
  Object.fromEntries(one.heard().map(({ of }) => [of, one.filled(of)]));

/** What is asked of the containers, and the writing: each is a place to be killed before. */
const STEPS = 52;

describe.concurrent('an issue', () => {
  it('has as many steps as are killed here', async () => {
    const one = world();
    const engine = one.start();
    await engine.said((line) => line === READY);
    expect(engine.lines.at(-1)).toMatch(/^(?:ready|steps)/);
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(`steps: ${String(STEPS)}`);
    expect(given(one)).toEqual(COMMANDS);
    await engine.kill();
  });

  it.each(Array.from({ length: STEPS }, (_, at) => at + 1))(
    'whose program is killed at step %i goes on, and nothing is lost or done twice',
    async (step) => {
      const one = world();
      const engine = one.start(String(step));
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      const fills = fillsOf(one);

      const next = one.start();
      await next.said((line) => line === READY);
      // Each task is given once. After that Claude is told only that it was interrupted.
      const all = given(one);
      expect(all, where).toEqual([...new Set(all)]);
      expect(fillsOf(one), where).toMatchObject(fills);
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
        // That of the program and that of the two tasks: the other two are of no use any more.
        expect(one.there('volumes'), where).toHaveLength(2);
      });
      expect(one.decided(), where).toBeLessThanOrEqual(step === 1 ? 2 : 1);
      await next.kill();
    },
  );
});

const isReady = (line: string) => line === READY;

let done: Promise<World> | undefined;
/** A work that is ready, for what comes after it: to do it is most of the time of a test here. */
const finished = () =>
  (done ??= (async () => {
    const one = world();
    const engine = one.start();
    await engine.said((line) => line.startsWith('steps: '));
    await engine.kill();
    return one;
  })());

const files = ['src/seed.test.ts', 'src/seed.ts'].map((path) => ({
  ...{ path, is: 'changed', added: 1, removed: 0, lines: '@@ -1 +1,2 @@\n+x' },
}));
const MARKED = '5'.repeat(40);
/** A base that moved while Claude was at work, with a conflict. */
const CONFLICT = {
  trees: { ...trees, [MARKED]: { tree: MARKED, files } },
  trial: {
    only: { prints: FIXED_TESTS },
    bring: { prints: JSON.stringify({ tree: MARKED, files, conflicts: ['src/seed.ts'] }) },
  },
};
/** One that moved while the person was reading, with none. */
const NONE = {
  trial: {
    only: { prints: FIXED_TESTS },
    bring: { prints: JSON.stringify({ tree: '3'.repeat(40), files, conflicts: [] }) },
  },
};

describe.concurrent.each([
  ['moves', 45, 24, CONFLICT, [...COMMANDS.slice(0, 2), `${PLAN} 1.3`, ...COMMANDS.slice(2)]],
  ['press', 13, 13, NONE, COMMANDS],
] as const)('a base that has moved: %s', (then, many, own, says, commands) => {
  const begun = async () => world(says, then === 'press' ? await finished() : undefined);

  it('has as many steps as are killed here', async () => {
    const one = await begun();
    const engine = one.start('', then);
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(`steps: ${String(many)}`);
    expect(given(one)).toEqual(commands);
    await engine.kill();
  });

  it.each(Array.from({ length: own }, (_, at) => at + 1))(
    'is killed at step %i: the change is on the new base, and nothing is done twice or sent',
    async (step) => {
      const one = await begun();
      const engine = one.start(String(step), then);
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      const fills = fillsOf(one);
      const weighed = one.weighed();

      const next = one.start();
      await next.said(isReady);
      expect(given(one), where).toEqual(commands);
      expect(fillsOf(one), where).toMatchObject(fills);
      // A press that was not written yet was not heard: the change is as it was, and can be sent.
      expect(one.run()?.commit, where).toBe(
        (then === 'press' && step === 1 ? 'a' : 'b').repeat(40),
      );
      // After a kill the person is asked again.
      expect(one.weighed(), where).toBe(weighed);
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
        expect(one.there('volumes'), where).toHaveLength(2);
      });
      await next.kill();
    },
  );
});

/** What the person reads and sends, without how long it took. */
const workOf = (one: KeptRun | Work | undefined) => {
  const { commit, copied, tree, tests, files, review, pull, steps = [] } = one ?? {};
  const all = steps.map(({ what, name, is }) => [what, name, is]);
  return { commit, copied, tree, tests, files, review, pull, steps: all };
};
const BETWEEN = { prints: JSON.stringify({ tree: '6'.repeat(40), files: files.slice(0, 1) }) };
const ASKED = { trial: { only: { prints: FIXED_TESTS }, between: BETWEEN } };
const WISH = 'Made-up wish';

describe.concurrent.each([
  ['and is done', {}, 38, 28, READY_ASKED, [`${PLAN} 1.4`, '/self-review', '/handover']],
  ['and is not done', { no: true }, 12, 12, READY, [`${PLAN} 1.4`]],
] as const)(
  'a change that is asked of a finished work, %s',
  (_, more, many, own, line, commands) => {
    const says = { ...ASKED, ...more };

    it('has as many steps as are killed here', async () => {
      const one = world(says, await finished());
      const engine = one.start('', 'asks');
      expect(await engine.said((said) => said.startsWith('steps: '))).toBe(
        `steps: ${String(many)}`,
      );
      expect(given(one)).toEqual([...COMMANDS, ...commands]);
      await engine.kill();
    });

    it.each(Array.from({ length: own }, (_each, at) => at + 1))(
      'is killed at step %i: neither the work of before nor what was written is lost',
      async (step) => {
        const before = workOf((await finished()).run());
        const one = world(says, await finished());
        const engine = one.start(String(step), 'asks');
        const where = await engine.said((said) => said.startsWith('stopped '));
        await engine.kill();
        const fills = fillsOf(one);
        const there = one.run();
        if (there?.asked && there.at !== 'ready') {
          expect(workOf(there.before?.[0]), where).toEqual(before);
          expect(there.asked.at(-1)?.text, where).toBe(WISH);
        } else if (!there?.asked) {
          expect(workOf(there), where).toEqual(before);
          expect(there?.unsent, where).toBe(WISH);
        }

        const next = one.start();
        // A press that was not written yet was not heard.
        await next.said((said) => said === (step === 1 ? READY : line));
        expect(given(one), where).toEqual([...COMMANDS, ...(step === 1 ? [] : commands)]);
        expect(fillsOf(one), where).toMatchObject(fills);
        expect(one.run()?.out, where).toBeUndefined();
        await waitFor(() => {
          expect(one.there('containers'), where).toEqual([]);
          expect(one.there('volumes'), where).toHaveLength(2);
        });
        await next.kill();
      },
    );
  },
);

describe.concurrent.each([
  ['back', 1, 'a'],
  ['back-moved', 12, 'b'],
] as const)('the way back to how it was: %s', (then, own, commit) => {
  const says = { trial: { ...ASKED.trial, ...NONE.trial } };

  it('has as many steps as are killed here', async () => {
    const one = world(says, await finished());
    const engine = one.start('', then);
    expect(await engine.said((said) => said.startsWith('steps: '))).toBe(`steps: ${String(own)}`);
    expect(one.run()).toMatchObject({ commit: commit.repeat(40), unsent: WISH });
    await engine.kill();
  });

  it.each(Array.from({ length: own }, (_, at) => at + 1))(
    'is killed at step %i: it is the one or the other, and whole',
    async (step) => {
      const one = world(says, await finished());
      const engine = one.start(String(step), then);
      const where = await engine.said((said) => said.startsWith('stopped '));
      await engine.kill();
      // Before it is written the press was not heard.
      const isAsked = step === 1 && then === 'back';
      const next = one.start();
      await next.said((said) => said === (isAsked ? READY_ASKED : READY));
      const { tree, before = [], unsent, asked = [] } = one.run() ?? {};
      const all = { tree, before: before.length, unsent, asked: asked.length };
      expect(one.run()?.commit, where).toBe(commit.repeat(40));
      expect(all, where).toEqual(
        step === 1
          ? { tree: (isAsked ? '6' : '3').repeat(40), before: 1, unsent: undefined, asked: 1 }
          : { tree: '3'.repeat(40), before: 0, unsent: WISH, asked: 0 },
      );
      await waitFor(() => {
        expect(one.there('volumes'), where).toHaveLength(2);
      });
      await next.kill();
    },
  );
});

describe.concurrent('a hint after two tries that were not good', () => {
  const TWICE = ['1'.repeat(40), '2'.repeat(40), FIXED_TESTS];
  const RED = { red: Object.fromEntries(TWICE.map((tree) => [tree, ['test']])) };
  const WITH_IT = 36;
  const hints = (one: ReturnType<typeof world>) =>
    one.heard().filter(({ text }) => text.includes('> Made-up hint'));

  let stopped: Promise<World> | undefined;
  const begun = async () => world(RED, await (stopped ??= twice()));
  /** Stopped after two tries, with the words of Claude. */
  async function twice(): Promise<World> {
    const one = world(RED);
    const engine = one.start();
    await engine.said((line) => line.startsWith('steps: '));
    await engine.kill();
    return one;
  }

  it('has as many steps as are killed here', async () => {
    const one = await begun();
    const engine = one.start('', 'hint');
    await engine.said((line) => line === 'words: Made up: it is red');
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(
      `steps: ${String(WITH_IT)}`,
    );
    expect(engine.lines.some(isReady)).toBe(true);
    expect(hints(one)).toHaveLength(1);
    await engine.kill();
  });

  it('is asked for all the same when it is killed while Claude says what does not go', async () => {
    const one = world({ ...RED, stays: 'why' });
    const engine = one.start('', 'hint');
    await waitFor(() => {
      expect(one.heard().at(-1)?.text).toContain('give_reason');
    });
    await engine.kill();
    const next = one.start('', 'hint');
    await next.said((line) => line === 'words: none');
    await next.said(isReady);
    expect(hints(one)).toHaveLength(1);
    await waitFor(() => {
      expect(one.there('containers')).toEqual([]);
    });
    await next.kill();
  });

  it.each(Array.from({ length: 6 }, (_, at) => at + 1))(
    'is killed at step %i, and Claude is given it, a second time only as what it was told last',
    async (step) => {
      const one = await begun();
      const engine = one.start(String(step), 'hint');
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      // Written or given: from the second step on it is there.
      const { hint, owed = '' } = one.run() ?? {};
      if (step > 1) expect(hint ?? owed, where).toContain('Made-up hint');
      const next = one.start('', 'hint');
      await next.said(isReady);
      const all = hints(one);
      const again = all.filter(({ text }) => text.startsWith('You were interrupted'));
      expect(all.length, where).toBeGreaterThan(0);
      expect(all.length - again.length, where).toBeLessThanOrEqual(1);
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
        expect(one.there('volumes'), where).toHaveLength(2);
      });
      await next.kill();
    },
  );
});

const TO_UPDATE = 43;
/** Git's name for no files at all: those of the branch are the same as GitHub says, none. */
const NOTHING = { outgoing: { base: '4b825dc642cb6eb9a060e54bf8d69288fbee4904', objects: {} } };
const OPEN = { ...CONFLICT, ...NOTHING };
// Its files are not proven here: that is why it stops, once all of it was done.
const isAtItsEnd = (line: string) => line === 'held: unexpected';

describe.concurrent('a pull request in conflict', () => {
  const commands = [`/execute-plan-tasks /work/plan/300.PLAN.md 1.3`, '/self-review'];

  it('has as many steps as are killed here', async () => {
    const one = world(OPEN);
    const engine = one.start('', 'solve');
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(
      `steps: ${String(TO_UPDATE)}`,
    );
    expect(engine.lines.some(isAtItsEnd)).toBe(true);
    expect(given(one)).toEqual(commands);
    await engine.kill();
  });

  it.each(Array.from({ length: TO_UPDATE }, (_, at) => at + 1))(
    'is killed at step %i, and goes on with nothing lost or done twice',
    async (step) => {
      const one = world(OPEN);
      const engine = one.start(String(step), 'solve');
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      const fills = fillsOf(one);

      const next = one.start('', 'solve');
      await next.said(isAtItsEnd);
      expect(given(one), where).toEqual(commands);
      expect(fillsOf(one), where).toMatchObject(fills);
      expect(one.run()?.commit, where).toBe('b'.repeat(40));
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
        expect(one.there('volumes'), where).toHaveLength(1);
      });
      expect(one.decided('solve pull'), where).toBeLessThanOrEqual(step === 1 ? 2 : 1);
      await next.kill();
    },
  );
});

/**
 * What the person does, how many steps it has with what follows it, and how many of them are its
 * own: the others of a new beginning are those of above.
 */
describe.concurrent.each([
  ['/execute-plan-tasks /work/plan/12.PLAN.md 1.2', 38, 12, { stays: 'issue' }],
  ['/self-review', 26, 10, { stays: 'review' }],
  ['/handover', 10, 10, { stays: 'text' }],
  ['there', 5, 5, {}],
  ['zero', 58, 10, {}],
] as const)('a work that is stopped or paused, then: %s', (then, many, own, says) => {
  const begun = async () => world(says, then.startsWith('/') ? undefined : await finished());

  it('has as many steps as are killed here', async () => {
    const one = await begun();
    const engine = one.start('', then);
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(`steps: ${String(many)}`);
    await engine.kill();
  });

  it.each(Array.from({ length: own }, (_, at) => at + 1))(
    'is killed at step %i: nothing is lost, and nothing is deleted that was not asked for',
    async (step) => {
      const one = await begun();
      const engine = one.start(String(step), then);
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      const before = one.heard().length;
      const fills = fillsOf(one);

      const next = one.start();
      await next.said(isReady);
      const all = given(one);
      if (then === 'zero') {
        // Whole twice at the most: the work before, and the one that the person asked for.
        expect(all.length, where).toBeLessThanOrEqual(8);
      } else {
        expect(all, where).toEqual(COMMANDS);
        expect(fillsOf(one), where).toMatchObject(fills);
        if (then === 'there') expect(one.heard(), where).toHaveLength(before);
      }
      // One work for the issue, with its two copies, and nothing that runs.
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
        expect(one.there('volumes'), where).toHaveLength(2);
      });
      await next.kill();
    },
  );
});
