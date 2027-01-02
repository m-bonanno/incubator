import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';

const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};

let folder: string;
let dataDir: string;

const says = (what: object) => {
  writeFileSync(join(folder, 'says.json'), JSON.stringify(what));
};
const left = () =>
  ['containers', 'volumes'].flatMap((kind) => readdirSync(join(folder, kind))).length;
const start = (what = '') => startChild('trying-process.ts', dataDir, what);

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-trials-killed-'));
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-trials-killed-'));
  prepare(folder, dataDir);
});
afterEach(async () => {
  await killChildren();
  for (const one of [folder, dataDir])
    rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

it.each([
  ['its files are copied', { trial: { copy: { waits: true } } }, 'running running waiting waiting'],
  ['its packages come', { trial: { packages: { waits: true } } }, 'running green running waiting'],
  ['a check runs', { trial: { lint: { waits: true } } }, 'running green green running'],
  [
    'it is taken away',
    { trial: { lint: { silent: true } }, never: 'remove' },
    'over green green unclear',
  ],
])('a trial whose program is killed while %s', async (_, what, moment) => {
  says(what);
  const engine = start('try');
  await engine.said((line) => line === moment);
  await expect.poll(left, { timeout: 15_000 }).toBeGreaterThan(0);
  await engine.kill();

  // Nothing is tried again by itself, and what was left is taken away.
  says({});
  const next = start();
  await next.said((line) => line === 'usable');
  // It says that it was cut, unless it was over and only its files were still there.
  if (moment.startsWith('running')) await next.said((line) => line === 'cut');
  await expect.poll(left, { timeout: 20_000 }).toBe(0);
  const others = next.lines.filter((line) => line !== 'usable');
  expect(new Set(others)).toEqual(new Set(moment.startsWith('running') ? ['cut'] : []));
  await next.kill();

  const again = start('try');
  await again.said((line) => line === 'over green green green');
  await expect.poll(left, { timeout: 20_000 }).toBe(0);
});

it('a trial whose program is closed while a check runs leaves nothing when it ends', async () => {
  says({ trial: { lint: { waits: true } } });
  const engine = start('try then close');
  await engine.said((line) => line === 'closed');
  expect(left()).toBe(0);
  await engine.kill();

  says({});
  const next = start();
  await next.said((line) => line === 'cut');
});
