import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { id } from './fixtures/entries.ts';
import { readJournal } from './journal-file.ts';

vi.setConfig({ testTimeout: 30_000 });
const poll = <T>(value: () => T) => expect.poll(value, { timeout: 15_000 });
const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};
const SESSION = join(import.meta.dirname, 'fixtures/pretend-session.cjs');
const kinds = { acts: new Set(['start session', 'stop session']), decisions: new Map() };

let folder: string;
let dataDir: string;

const says = (session: string) => {
  writeFileSync(join(folder, 'says.json'), JSON.stringify({ session }));
};
const start = (stop = '', what = '') =>
  startChild('session-process.ts', dataDir, id(1), stop, what);
const said = (what: string) => (line: string) => line === what;
const containers = () => readdirSync(join(folder, 'containers')).length;
const begun = () =>
  readFileSync(join(folder, 'calls.jsonl'), 'utf8').split('"session"]').length - 1;
const read = () => readJournal(readFileSync(join(dataDir, 'journal.jsonl')), kinds);

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-sessions-killed-'));
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-sessions-killed-'));
  prepare(folder, dataDir);
  says(SESSION);
});
afterEach(async () => {
  await killChildren();
  for (const one of [folder, dataDir])
    rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

const steps: [string, number, () => Promise<void>][] = [
  [
    'before its start is written',
    0,
    async () => {
      const engine = start('begin', 'turn');
      await engine.said(said('stopped'));
      await engine.kill();
    },
  ],
  [
    'while it starts',
    1,
    async () => {
      const silent = join(folder, 'silent.cjs');
      writeFileSync(silent, 'module.exports = () => process.stdin.resume();');
      says(silent);
      const engine = start('', 'turn');
      await poll(containers).toBe(1);
      await engine.kill();
      says(SESSION);
    },
  ],
  [
    'once it has started, before that is written',
    1,
    async () => {
      const engine = start('end', 'turn');
      await engine.said(said('stopped'));
      await engine.kill();
    },
  ],
  [
    'once its turn is over',
    1,
    async () => {
      const engine = start('', 'turn');
      await engine.said(said('turn: done'));
      await engine.kill();
    },
  ],
];

it.each(steps)('a session whose program is killed %s', async (_, left, killThere) => {
  await killThere();
  expect([containers(), begun()]).toEqual([left, left]);

  // Nothing starts again by itself, and what was left is taken away.
  const engine = start();
  await engine.said(said('usable'));
  await poll(containers).toBe(0);
  await poll(() => left === 0 || read().memory.open().length === 0).toBe(true);
  expect(begun()).toBe(left);
  await engine.kill();

  const again = start('', 'turn');
  await again.said(said('turn: done'));
  expect([containers(), begun()]).toEqual([1, left + 1]);
});
