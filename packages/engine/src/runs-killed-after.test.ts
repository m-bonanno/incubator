import { describe, expect, it, vi } from 'vitest';
import {
  COMMANDS,
  CONFLICT,
  files,
  fillsOf,
  finished,
  FIXED_TESTS,
  given,
  isReady,
  NONE,
  PLAN,
  READY,
  READY_ASKED,
  world,
  type World,
} from './fixtures/killed-world.ts';
import { waitFor } from './fixtures/wait-for.ts';
import type { KeptRun, Work } from './run-file.ts';

// As in `runs-killed.test.ts`.
vi.setConfig({ testTimeout: 120_000 });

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
  ['and is done', {}, 39, 29, READY_ASKED, [`${PLAN} 1.4`, '/self-review', '/handover']],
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
