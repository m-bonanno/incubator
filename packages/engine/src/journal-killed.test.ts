import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { id, kinds } from './fixtures/entries.ts';
import { readJournal } from './journal-file.ts';

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-journal-'));
});

afterEach(async () => {
  await killChildren();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('a process that is killed while it writes', () => {
  it('has every entry that it was told was written, 20 times', async () => {
    const kill = async (time: number) => {
      const dir = join(dataDir, String(time));
      mkdirSync(dir);
      const child = startChild('writing-process.ts', dir);
      await child.said((line) => line === `begin ${String(1 + time * 3)}`);
      await wait(time * 1.7);
      await child.kill();
      const told = child.lines.length;
      expect(told).toBeGreaterThan(time * 6);
      const file = readFileSync(join(dir, 'journal.jsonl'));
      const { state, memory } = readJournal(file, kinds);
      expect(state).toBe('usable');
      const written = file.toString('latin1').split('\n').length - 1;
      expect(written).toBeGreaterThanOrEqual(told);
      const lastTold = child.lines.at(-1)?.split(' ') ?? [];
      const ended = memory.lastSaid(id(Number(lastTold[1])));
      if (lastTold[0] === 'end') expect(ended).toBe(true);
    };
    for (let batch = 0; batch < 20; batch += 5) {
      await Promise.all([0, 1, 2, 3, 4].map((one) => kill(batch + one)));
    }
  }, 60_000);
});
