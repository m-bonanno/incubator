import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { Said } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { at, id, kinds, yes } from './fixtures/entries.ts';
import type { Stop } from './fixtures/made-up-act.ts';
import { openWorld, type World } from './fixtures/world.ts';
import { readJournal, seal } from './journal-file.ts';

const QUIET = 400;
// A process has to start meanwhile, on a computer that can be busy.
const poll = <T>(value: () => T) => expect.poll(value, { timeout: 15_000 });
const DECISION = id(1);

let dataDir: string;
let world: World;

const path = () => join(dataDir, 'journal.jsonl');
const start = (stop: Stop = 'none') =>
  startChild('acting-process.ts', dataDir, world.url, String(QUIET), stop);
const said = (what: string) => (line: string) => line === what;
const read = () => readJournal(readFileSync(path()), kinds);
const entries = () =>
  readFileSync(path(), 'latin1')
    .trimEnd()
    .split('\n')
    .map((line) => (JSON.parse(line) as Said).entry);

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-killed-'));
  world = await openWorld();
  // The yes was given before, and is owed its act.
  appendFileSync(path(), `${seal(at(yes(1)))}\n`);
});

afterEach(async () => {
  await killChildren();
  await world.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const steps: [string, () => Promise<void>][] = [
  [
    'before the beginning is written',
    async () => {
      const engine = start('begin');
      await engine.said(said('stopped'));
      await engine.kill();
      expect([entries(), world.count(DECISION)]).toEqual([['decision'], 0]);
    },
  ],
  [
    'after the beginning, before the act',
    async () => {
      const engine = start('do');
      await engine.said(said('stopped'));
      await engine.kill();
      expect([entries(), world.count(DECISION)]).toEqual([['decision', 'begin'], 0]);
    },
  ],
  [
    'during the act',
    async () => {
      world.answers = 'never';
      const engine = start();
      await poll(() => world.count(DECISION)).toBe(1);
      await engine.kill();
      world.answers = 'at once';
      expect(entries()).toEqual(['decision', 'begin']);
    },
  ],
  [
    'after the act, before its end is written',
    async () => {
      const engine = start('end');
      await engine.said(said('stopped'));
      await engine.kill();
      expect([entries(), world.count(DECISION)]).toEqual([['decision', 'begin'], 1]);
    },
  ],
  [
    'after its end',
    async () => {
      const engine = start();
      await engine.said(said('end'));
      await engine.kill();
      expect([entries(), world.count(DECISION)]).toEqual([['decision', 'begin', 'end'], 1]);
    },
  ],
];

/** Starts again, and waits until nothing more can begin. */
async function goOn(): Promise<void> {
  const engine = start();
  await engine.said(said('usable'));
  // Before the act begins nothing is open either.
  await poll(() => readFileSync(path(), 'latin1')).toContain('"outcome":"done"');
  await wait(QUIET + 200);
  await engine.kill();
}

describe('an engine killed', () => {
  it.each(steps)('%s does the act once', async (_, killThere) => {
    await killThere();
    await goOn();
    expect(world.count(DECISION)).toBe(1);
    expect(read()).toMatchObject({ state: 'usable' });
    expect(read().memory.open()).toEqual([]);
  });

  // Without this, the tests above could pass with a journal that proves nothing.
  it('during the act does it twice when the world tells a lie', async () => {
    await steps[2]?.[1]();
    world.lies = true;
    await goOn();
    expect(world.count(DECISION)).toBe(2);
  });

  it('during an act that the world does late does it once', async () => {
    world.answers = 'late';
    const engine = start();
    await poll(world.owes).toBe(1);
    await engine.kill();
    world.answers = 'at once';
    const next = start();
    await poll(world.asked).toBe(1);
    expect(world.count(DECISION)).toBe(0);
    world.doLate();
    await next.said(said('end'));
    expect(world.count(DECISION)).toBe(1);
  });
});

describe('a world that closes the connection', () => {
  it('is asked again, with no new start and no second act', async () => {
    world.answers = 'closed';
    const engine = start();
    await poll(world.asked).toBe(1);
    expect(world.count(DECISION)).toBe(1);
    world.answers = 'at once';
    await engine.said(said('end'));
    expect(world.count(DECISION)).toBe(1);
  });
});

describe('two engines on one folder', () => {
  it('write one at a time, and the second goes on from the first', async () => {
    world.answers = 'never';
    const first = start();
    await poll(() => world.count(DECISION)).toBe(1);
    const second = start();
    await second.said(said('journal: led elsewhere'));
    const was = readFileSync(path(), 'latin1');
    await wait(QUIET * 2);
    expect(second.lines).toEqual(['journal: led elsewhere']);
    expect(readFileSync(path(), 'latin1')).toBe(was);
    expect(world.asked()).toBe(0);
    await first.kill();
    await second.said(said('end'));
    expect(world.count(DECISION)).toBe(1);
    expect(entries()).toEqual(['decision', 'begin', 'end']);
  });
});
