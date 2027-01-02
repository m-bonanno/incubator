import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { allWritten, openWhole } from './whole-file.ts';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-whole-'));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const isNumber = (value: unknown): value is number => typeof value === 'number';
const open = (name: string) => openWhole(join(folder, name), isNumber, 0);

it('waits for what is being written, for what is in the queue, and for what follows it', async () => {
  const [one, other] = [await open('one'), await open('other')];
  void one.write(1);
  void one.write(2).then(() => other.write(3));
  await allWritten();
  expect((await readdir(folder)).sort()).toEqual(['one', 'other']);
  expect(await readFile(join(folder, 'one'), 'utf8')).toBe('2');
});

it('does not wait for ever for what could not be written', async () => {
  const file = await open('one');
  await rm(folder, { recursive: true });
  const written = expect(file.write(1)).rejects.toThrow('ENOENT');
  await allWritten();
  await written;
});

it('has nothing to wait for when nothing is written', async () => {
  await expect(allWritten()).resolves.toBeUndefined();
});
