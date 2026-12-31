import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openLanguage } from './language.ts';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-language-'));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

it('starts in English, and writes nothing until one is chosen', async () => {
  expect(openLanguage(folder).now()).toBe('en');
  await expect(readFile(join(folder, 'settings.json'))).rejects.toThrow('ENOENT');
});

it('is still the chosen one when it is opened again', () => {
  const language = openLanguage(folder);
  language.choose('it');
  expect(language.now()).toBe('it');
  expect(openLanguage(folder).now()).toBe('it');
  openLanguage(folder).choose('en');
  expect(openLanguage(folder).now()).toBe('en');
});

it.each(['', '{ "made up', 'null', '"it"', '{"language":"xx"}', '{"language":["it"]}'])(
  'is English when the file holds %j',
  async (content) => {
    await writeFile(join(folder, 'settings.json'), content);
    expect(openLanguage(folder).now()).toBe('en');
  },
);

it('refuses what is not a language', async () => {
  const language = openLanguage(folder);
  for (const other of ['xx', '', undefined, null, 1, ['it'], { it: true }]) language.choose(other);
  expect(language.now()).toBe('en');
  await expect(readFile(join(folder, 'settings.json'))).rejects.toThrow('ENOENT');
});

it('is the chosen one until the app is closed when it cannot be written, and says so', () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const language = openLanguage(join(folder, 'not-there'));
  language.choose('it');
  expect(language.now()).toBe('it');
  expect(said.mock.calls).toEqual([['The language was not written: ENOENT']]);
});
