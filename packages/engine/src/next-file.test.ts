import { spawn } from 'node:child_process';
import { on, once } from 'node:events';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { large } from './fixtures/next-writer.ts';
import { NO_ORDER, openNextFile, type KeptNext, type KeptOrder } from './next-file.ts';

let folder: string;
const path = () => join(folder, 'next.json');

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-next-'));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const ONE: KeptNext = {
  ...{ repository: 7, number: 12, nodeId: 'I_12', size: 'short', mine: true },
  ...{ title: 'Made-up issue', url: 'https://github.com/acme/made-up/issues/12', body: '' },
};
const ORDER: KeptOrder = {
  version: 1,
  next: [ONE],
  changed: [{ repository: 7, number: 3, nodeId: 'I_3', title: 'Another', url: ONE.url }],
};

describe('the file of what comes next', () => {
  it('is an empty order when it is not there, and gives back what was written', async () => {
    expect(await (await openNextFile(folder)).read()).toEqual({
      readable: true,
      content: NO_ORDER,
    });
    await (await openNextFile(folder)).write(ORDER);
    expect(await (await openNextFile(folder)).read()).toEqual({ readable: true, content: ORDER });
    expect(await readdir(folder)).toEqual(['next.json']);
  });

  it.each<[string, unknown]>([
    ['of another version', { ...ORDER, version: 2 }],
    ['with a size that is not one', { ...ORDER, next: [{ ...ONE, size: 'large' }] }],
    ['with an issue with no text', { ...ORDER, next: [{ ...ONE, body: undefined }] }],
    ['with more than we know', { ...ORDER, more: 1 }],
  ])('cannot be read when it is %s, and stays as it was', async (_, content) => {
    await writeFile(path(), JSON.stringify(content));
    expect(await (await openNextFile(folder)).read()).toEqual({ readable: false, path: path() });
    expect(await readFile(path(), 'utf8')).toBe(JSON.stringify(content));
  });

  it('is whole when the process is killed, at any moment', { timeout: 60_000 }, async () => {
    const orders = [large('a'), large('b')].map((order) => JSON.stringify(order));
    const killedAfter = async (letter: string, milliseconds: number) => {
      const own = await mkdtemp(join(folder, 'killed-'));
      const writer = join(import.meta.dirname, 'fixtures', 'next-writer.ts');
      const child = spawn(process.execPath, [writer, own]);
      const ended = once(child, 'exit');
      // Once this one is written, and the other begins: also where the disk is slow.
      for await (const [said] of on(child.stdout, 'data')) if (String(said).includes(letter)) break;
      await wait(milliseconds);
      child.kill('SIGKILL');
      await ended;
      const read = await (await openNextFile(own)).read();
      return read.readable ? orders.indexOf(JSON.stringify(read.content)) : 'not readable';
    };
    const seen: (number | string)[] = [];
    for (let batch = 0; batch < 5; batch += 1) {
      const moments = [0, 1, 2, 3].map((one) => batch * 17 + one * 5);
      seen.push(
        ...(await Promise.all(
          moments.map((moment, at) => killedAfter(at % 2 === 0 ? 'a' : 'b', moment)),
        )),
      );
    }
    expect(seen).toHaveLength(20);
    // Both orders: the kills did come at different moments of the writing.
    expect([...new Set(seen)].sort()).toEqual([0, 1]);
  });
});
