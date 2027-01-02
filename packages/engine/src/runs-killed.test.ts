import { describe, expect, it, vi } from 'vitest';
import {
  COMMANDS,
  CONFLICT,
  fillsOf,
  finished,
  given,
  isReady,
  NONE,
  PLAN,
  READY,
  world,
} from './fixtures/killed-world.ts';
import { waitFor } from './fixtures/wait-for.ts';

// A whole work, twice, and each thing that is asked of a container is a process.
vi.setConfig({ testTimeout: 120_000 });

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
