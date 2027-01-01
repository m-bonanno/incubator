import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { waitFor } from './fixtures/wait-for.ts';

const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};
const session = join(import.meta.dirname, 'fixtures/pretend-issue.cjs');
const READY = 'ready: src/seed.test.ts src/seed.ts';
const COMMAND = /^\/execute-plan-tasks \S+ (1\.\d)$/;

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

/** An engine with its containers, outside of it. */
function world() {
  const [folder, dataDir] = [newFolder(), newFolder()];
  prepare(folder, dataDir);
  const red = { ['1'.repeat(40)]: ['test'] };
  writeFileSync(join(folder, 'says.json'), JSON.stringify({ session, red }));
  writeFileSync(join(folder, 'heard.jsonl'), '');
  const linesOf = (path: string) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as unknown);
  return {
    start: (step = '') => startChild('running-process.ts', dataDir, step),
    there: (kind: 'containers' | 'volumes') => readdirSync(join(folder, kind)),
    heard: () => linesOf(join(folder, 'heard.jsonl')) as string[],
    /** How many times Claude's copy was filled. */
    filled: () =>
      (linesOf(join(folder, 'calls.jsonl')) as { args: string[] }[]).filter(
        ({ args }) => args.at(-2) === 'hand',
      ).length,
    decided: () =>
      linesOf(join(dataDir, 'journal.jsonl')).filter((line) =>
        JSON.stringify(line).includes('"start issue"'),
      ).length,
  };
}

/** What is asked of the containers, and the writing: each is a place to be killed before. */
const STEPS = 25;

describe.concurrent('an issue', () => {
  it('has as many steps as are killed here', async () => {
    const one = world();
    const engine = one.start();
    await engine.said((line) => line === READY);
    expect(engine.lines.at(-1)).toMatch(/^(?:ready|steps)/);
    expect(await engine.said((line) => line.startsWith('steps: '))).toBe(`steps: ${String(STEPS)}`);
    expect(one.heard()).toHaveLength(2);
    await engine.kill();
  });

  it.each(Array.from({ length: STEPS }, (_, at) => at + 1))(
    'whose program is killed at step %i goes on, and nothing is lost or done twice',
    async (step) => {
      const one = world();
      const engine = one.start(String(step));
      const where = await engine.said((line) => line.startsWith('stopped '));
      await engine.kill();
      const before = { heard: one.heard().length, filled: one.filled() };

      const next = one.start();
      await next.said((line) => line === READY);
      // Each task is given once. After that Claude is told only that it was interrupted.
      const given = one.heard().flatMap((text) => COMMAND.exec(text)?.[1] ?? []);
      expect(given, where).toEqual([...new Set(given)]);
      // What Claude did is never written over.
      if (before.heard > 0) expect(one.filled(), where).toBe(before.filled);
      await waitFor(() => {
        expect(one.there('containers'), where).toEqual([]);
      });
      expect(one.there('volumes'), where).toHaveLength(2);
      expect(one.decided(), where).toBeLessThanOrEqual(step === 1 ? 2 : 1);
      await next.kill();
    },
  );
});
