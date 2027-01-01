import { spawn } from 'node:child_process';
import { on, once } from 'node:events';
import * as disk from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { facts, workflow } from '../../core/src/fixtures/facts.ts';
import { openProfilesFile, type Kept } from './profiles-file.ts';
import { large } from './fixtures/profiles-writer.ts';

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof disk>();
  return { ...real, rename: vi.fn(real.rename) };
});

const { mkdir, mkdtemp, readdir, readFile, rm, writeFile } = disk;
const rename = vi.mocked(disk.rename);

let folder: string;
const path = () => join(folder, 'profiles.json');

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-profiles-'));
});
afterEach(async () => {
  rename.mockClear();
  await rm(folder, { recursive: true, force: true });
});

const SHOP: Kept = {
  id: 7,
  nodeId: 'R_7',
  name: 'acme/made-up-shop',
  profile: {
    facts: facts({
      workflows: { told: true, value: [workflow('release.yml', { sign: true })] },
      upToDate: { told: false },
      unhandled: {
        list: [{ source: 'ruleset', rule: 'merge_queue', value: { a: 1 } }],
        whole: true,
      },
    }),
    choices: {
      base: 'main',
      way: 'squash',
      checks: ['Lint'],
      release: { how: 'by itself', workflow: '.github/workflows/release.yml' },
    },
  },
};
const OLD: Kept = {
  ...SHOP,
  id: 8,
  profile: {
    facts: facts({ base: { name: 'old', is: 'renamed', to: 'new' } }),
    choices: { base: 'old', checks: [], release: { how: 'never' } },
  },
};

describe('the file of the profiles', () => {
  it('is an empty list when it is not there', async () => {
    const file = await openProfilesFile(folder);
    expect(await file.read()).toEqual({ readable: true, repositories: [] });
    expect(await readdir(folder)).toEqual([]);
  });

  it('gives back what was written, also when it is opened again', async () => {
    await (await openProfilesFile(folder)).write([SHOP, OLD]);
    const file = await openProfilesFile(folder);
    expect(await file.read()).toEqual({ readable: true, repositories: [SHOP, OLD] });
    expect(await readdir(folder)).toEqual(['profiles.json']);
  });

  it('writes one list after the other', async () => {
    const file = await openProfilesFile(folder);
    await Promise.all([file.write([SHOP]), file.write([SHOP, OLD]), file.write([OLD])]);
    expect(await file.read()).toEqual({ readable: true, repositories: [OLD] });
  });

  const text = (change: object) => JSON.stringify({ version: 1, repositories: [], ...change });
  it.each([
    ['not JSON', '{"version":1,"reposi'],
    ['empty', ''],
    ['of another version', text({ version: 2 })],
    ['of another shape', JSON.stringify([])],
    ['of a list that is none', text({ repositories: {} })],
    ['with a repository with no number', text({ repositories: [{ ...SHOP, id: '7' }] })],
    [
      'with a name that every object has',
      '{"version":1,"repositories":[],"__proto__":{},"toString":1}',
    ],
    ['with a repository with more than we know', text({ repositories: [{ ...SHOP, more: 1 }] })],
    [
      'with a way that is not one',
      text({
        repositories: [
          { ...SHOP, profile: { ...SHOP.profile, choices: { ...SHOP.profile.choices, way: 'x' } } },
        ],
      }),
    ],
  ])('cannot be read when it is %s, and stays as it was', async (_, content) => {
    await writeFile(path(), content);
    const file = await openProfilesFile(folder);
    expect(await file.read()).toEqual({ readable: false, path: path() });
    expect(await readFile(path(), 'utf8')).toBe(content);
  });

  it('cannot be read when a folder is in its place', async () => {
    await mkdir(path());
    const file = await openProfilesFile(folder);
    expect(await file.read()).toEqual({ readable: false, path: path() });
  });

  it('loses what a crash left before it was confirmed', async () => {
    await writeFile(join(folder, 'profiles.json.new'), 'made up');
    await openProfilesFile(folder);
    expect(await readdir(folder)).toEqual([]);
  });
});

describe('a write of the profiles', () => {
  const refused = Object.assign(new Error('made up'), { code: 'EPERM' });

  it('is tried again when the system refuses it for a moment', async () => {
    const file = await openProfilesFile(folder);
    rename.mockRejectedValueOnce(refused).mockRejectedValueOnce(refused);
    await file.write([SHOP]);
    expect(await file.read()).toEqual({ readable: true, repositories: [SHOP] });
  });

  it('that fails leaves the old list, no leftover, and the next one free', async () => {
    const file = await openProfilesFile(folder);
    await file.write([SHOP]);
    rename.mockRejectedValueOnce(Object.assign(new Error('made up'), { code: 'ENOSPC' }));
    await expect(file.write([OLD])).rejects.toThrow('made up');
    expect(await file.read()).toEqual({ readable: true, repositories: [SHOP] });
    expect(await readdir(folder)).toEqual(['profiles.json']);
    await file.write([SHOP, OLD]);
    expect(await file.read()).toEqual({ readable: true, repositories: [SHOP, OLD] });
  });

  it('that is always refused fails within about a second', async () => {
    const file = await openProfilesFile(folder);
    await mkdir(path());
    await expect(file.write([SHOP])).rejects.toThrow();
    expect(await readdir(folder)).toEqual(['profiles.json']);
  });

  it('is whole when the process is killed, at any moment', { timeout: 60_000 }, async () => {
    const lists = [large('a'), large('b')].map((list) => JSON.stringify(list));
    const killedAfter = async (letter: string, milliseconds: number) => {
      const own = await mkdtemp(join(folder, 'killed-'));
      const child = spawn(process.execPath, [
        join(import.meta.dirname, 'fixtures', 'profiles-writer.ts'),
        own,
      ]);
      const ended = once(child, 'exit');
      // Once this one is written, and the other begins: also where the disk is slow.
      for await (const [said] of on(child.stdout, 'data')) if (String(said).includes(letter)) break;
      await wait(milliseconds);
      child.kill('SIGKILL');
      await ended;
      const read = await (await openProfilesFile(own)).read();
      return read.readable ? lists.indexOf(JSON.stringify(read.repositories)) : 'not readable';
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
    // Both lists: the kills did come at different moments of the writing.
    expect([...new Set(seen)].sort()).toEqual([0, 1]);
  });
});
