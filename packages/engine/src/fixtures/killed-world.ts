import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';
import { markOf } from '../lead.ts';
import type { KeptRuns } from '../run-file.ts';
import { killChildren, startChild } from './child.ts';

const { prepare } = createRequire(import.meta.url)('./pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};
const session = join(import.meta.dirname, 'pretend-issue.cjs');
export const READY = 'ready: src/seed.test.ts src/seed.ts';
export const READY_ASKED = `${READY} src/asked.ts`;
const COMMAND = /^(\/execute-plan-tasks \S+ 1\.\d|\/self-review|\/handover)/;
export const PLAN = '/execute-plan-tasks /work/plan/12.PLAN.md';
export const COMMANDS = [`${PLAN} 1.1`, `${PLAN} 1.2`, '/self-review', '/handover'];
const { trees } = createRequire(import.meta.url)('./pretend-issue.cjs') as {
  trees: object;
};
/** The tests of the change as the review has left it, alone. */
export const FIXED_TESTS = '4'.repeat(40);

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
export function world(says: object = {}, from?: { readonly disk: Disk }) {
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

export type World = ReturnType<typeof world>;
/** The commands of the skills. What else Claude is told only goes on with them. */
export const given = (one: World) =>
  one.heard().flatMap(({ text }) => COMMAND.exec(text)?.[1] ?? []);
/** How many times each copy that Claude has worked in was filled: from then on never again. */
export const fillsOf = (one: World) =>
  Object.fromEntries(one.heard().map(({ of }) => [of, one.filled(of)]));

export const isReady = (line: string) => line === READY;

let done: Promise<World> | undefined;
/** A work that is ready, for what comes after it: to do it is most of the time of a test here. */
export const finished = () =>
  (done ??= (async () => {
    const one = world();
    const engine = one.start();
    await engine.said((line) => line.startsWith('steps: '));
    await engine.kill();
    return one;
  })());

export const files = ['src/seed.test.ts', 'src/seed.ts'].map((path) => ({
  ...{ path, is: 'changed', added: 1, removed: 0, lines: '@@ -1 +1,2 @@\n+x' },
}));
const MARKED = '5'.repeat(40);
/** A base that moved while Claude was at work, with a conflict. */
export const CONFLICT = {
  trees: { ...trees, [MARKED]: { tree: MARKED, files } },
  trial: {
    only: { prints: FIXED_TESTS },
    bring: { prints: JSON.stringify({ tree: MARKED, files, conflicts: ['src/seed.ts'] }) },
  },
};
/** One that moved while the person was reading, with none. */
export const NONE = {
  trial: {
    only: { prints: FIXED_TESTS },
    bring: { prints: JSON.stringify({ tree: '3'.repeat(40), files, conflicts: [] }) },
  },
};
