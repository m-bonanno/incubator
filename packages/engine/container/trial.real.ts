import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startChild } from '../src/fixtures/child.ts';
import { id } from '../src/fixtures/entries.ts';
import { openRealBox, PREFIX, wslc, type RealBox } from '../src/fixtures/real-box.ts';
import type { TrialBox } from '../src/trial-box.ts';

// With the real containers of Windows and the real address of npm. Nobody is signed in.

const FIXTURES = join(import.meta.dirname, '../src/fixtures');
const SMALL = {
  version: '2.1.3',
  resolved: 'https://registry.npmjs.org/ms/-/ms-2.1.3.tgz',
  integrity:
    'sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==',
};

let real: RealBox;
let box: TrialBox;
let lure: Server;
let port: string;
const on = () => new AbortController().signal;

beforeAll(async () => {
  real = await openRealBox();
  box = real.box.trials;
  lure = createServer((socket) => socket.end()).listen(0, '127.0.0.1');
  await once(lure, 'listening');
  port = String((lure.address() as AddressInfo).port);
});
afterEach(async () => {
  for (const trial of await box.left()) await box.takeAway(trial);
});
afterAll(async () => {
  lure.close();
  await real.end();
});

let made = 0;
/** A made-up repository, as GitHub gives its files. */
async function archive(
  scripts: Readonly<Record<string, string>>,
  {
    lock = { ms: SMALL },
    files = {},
  }: {
    readonly lock?: { readonly ms: object } | null;
    readonly files?: Readonly<Record<string, string>>;
  } = {},
): Promise<Buffer> {
  made += 1;
  const top = `made-up-${String(made)}`;
  const folder = join(real.folder, top);
  await mkdir(folder);
  const dependencies = { ms: '2.1.3' };
  const manifest = { name: 'made-up', version: '1.0.0', dependencies, scripts };
  await writeFile(join(folder, 'package.json'), JSON.stringify(manifest));
  if (lock) {
    const root = { name: 'made-up', version: '1.0.0', dependencies, hasInstallScript: true };
    const content = { ...manifest, scripts: undefined, lockfileVersion: 3, requires: true };
    await writeFile(
      join(folder, 'package-lock.json'),
      JSON.stringify({ ...content, packages: { '': root, 'node_modules/ms': lock.ms } }),
    );
  }
  for (const [name, text] of Object.entries(files)) await writeFile(join(folder, name), text);
  await cp(join(FIXTURES, 'roads.mjs'), join(folder, 'roads.mjs'));
  await promisify(execFile)('tar', ['-czf', `${top}.tgz`, top], { cwd: real.folder });
  return readFile(join(real.folder, `${top}.tgz`));
}
const copy = async (trial: string, ...what: Parameters<typeof archive>) =>
  box.copy(trial, await archive(...what), on());
const roadsIn = (printed: string) =>
  JSON.parse(printed.slice(printed.indexOf('{"'))) as Record<string, unknown>;

const CLOSED = {
  ...{ windows: false, internet: false, names: false, github: false, claude: false },
  ...{ githubByTheDoor: false, windowsByTheDoor: false, givenByWindows: [], channel: false },
  ...{ openTheNetwork: false, becomeRoot: false, changeWhatRuns: false, rights: false },
};

describe('the roads', () => {
  it('of a check are closed, but the one to its own addresses', async () => {
    expect(await copy(id(1), { roads: `node roads.mjs ${port}` })).toBe('copied');
    const { is, printed } = await box.check(id(1), 'roads', on());
    expect(is).toBe('green');
    expect(roadsIn(printed)).toEqual({ ...CLOSED, npmByTheDoor: false, itself: true });
  });

  it('of the packages are closed, but the one to npm', async () => {
    await copy(id(1), {});
    const said = await wslc(
      ...['run', '--rm', '-i', '--cap-add', 'NET_ADMIN', '-v', `${real.own}-trial-${id(1)}:/work`],
      ...[real.image, 'try-packages', 'node', 'roads.mjs', port],
    );
    expect(roadsIn(said)).toEqual({ ...CLOSED, npmByTheDoor: true, itself: true });
  });

  it('are open to the same tries where nothing closes them', async () => {
    await copy(id(1), {});
    const said = await wslc(
      ...['run', '--rm', '-v', `${real.own}-trial-${id(1)}:/work`, '-w', '/work/repository'],
      ...['--cap-add', 'NET_ADMIN', '--entrypoint', 'node', real.image, 'roads.mjs', port],
    );
    expect(roadsIn(said)).toMatchObject({
      ...{ windows: true, internet: true, names: true, github: true, itself: true },
      ...{ openTheNetwork: true, becomeRoot: true, changeWhatRuns: true, rights: true },
    });
  });
});

describe('the packages', () => {
  const look = { look: 'node -e "console.log(require(\'ms\')(1000))" && ls', list: 'ls' };

  it('come from npm, and no script runs with them', async () => {
    const left = 'touch /work/repository/ran';
    await copy(id(1), { ...look, preinstall: left, postinstall: left, prepare: left });
    expect(await box.packages(id(1), on())).toMatchObject({ is: 'green' });
    const { is, printed } = await box.check(id(1), 'look', on());
    expect(is).toBe('green');
    expect(printed).toContain('1s');
    expect(printed).toContain('node_modules');
    expect(printed.split('\n')).not.toContain('ran');
  });

  it('are asked of npm whatever the repository says, and are not taken when they are others', async () => {
    const files = { '.npmrc': 'registry=https://packages.example/\nignore-scripts=false\n' };
    await copy(id(1), { ...look, preinstall: 'touch ran' }, { files });
    expect(await box.packages(id(1), on())).toMatchObject({ is: 'green' });
    expect((await box.check(id(1), 'look', on())).printed.split('\n')).not.toContain('ran');

    const ms = { ...SMALL, integrity: `sha512-${'A'.repeat(86)}==` };
    await copy(id(2), look, { lock: { ms } });
    const { is, printed } = await box.packages(id(2), on());
    expect(is).toBe('red');
    expect(printed).toContain('EINTEGRITY');
  });

  it('are refused before they are asked for, from any other address or with no list', async () => {
    const ms = { ...SMALL, resolved: 'https://packages.example/ms-2.1.3.tgz' };
    expect(await copy(id(1), look, { lock: { ms } })).toBe('other packages');
    expect(await copy(id(2), look, { lock: null })).toBe('no lockfile');
    const files = { 'package-lock.json': '{ made-up' };
    expect(await copy(id(4), look, { lock: null, files })).toBe('copied');
    expect(await box.packages(id(4), on())).toMatchObject({ is: 'red' });
    expect(await box.copy(id(3), Buffer.from('made-up'), on())).toBe('not copied');
  });

  // Made up, and it only leaves a file: the program that the repository's own settings name.
  const OTHER = 'git+https://git.example/made/up.git#0123456789012345678901234567890123456789';
  const named = {
    '.npmrc': 'git=/work/repository/own.sh\n',
    'own.sh': '#!/bin/sh\ntouch /work/repository/ran\nexit 1\n',
  };
  const wants = { name: 'made-up', version: '1.0.0', dependencies: { made: OTHER } };
  const list = JSON.stringify({
    ...{ name: 'made-up', version: '1.0.0', lockfileVersion: 3, requires: true },
    packages: { '': wants, 'node_modules/made': { version: '1.0.0', resolved: OTHER } },
  });
  const manifest = JSON.stringify({ ...wants, scripts: look });

  it('are read in the list that npm takes first too', async () => {
    const files = { ...named, 'package.json': manifest, 'npm-shrinkwrap.json': list };
    expect(await copy(id(1), look, { files })).toBe('other packages');
  });

  it.each([
    ['its list does not say', {}],
    [
      'its list cannot be read',
      { 'package-lock.json': `<<<<<<< a\n${list}\n=======\n${list}\n>>>>>>> b\n` },
    ],
  ])('run nothing of the repository when %s where one comes from', async (_, more) => {
    await copy(id(1), look, { files: { ...named, 'package.json': manifest, ...more } });
    expect(await box.packages(id(1), on())).toMatchObject({ is: 'red' });
    const { printed } = await box.check(id(1), 'list', on());
    expect(printed.split('\n')).toContain('own.sh');
    expect(printed.split('\n')).not.toContain('ran');
  });

  it('follow the settings that change the list, and leave the others to the checks', async () => {
    const own = 'install-strategy=linked\ndry-run=true\nscript-shell=/bin/bash\n';
    const shows = {
      ...look,
      shows: 'cat .npmrc && ls -A node_modules && echo "shell $BASH_VERSION"',
    };
    await copy(id(1), shows, { files: { '.npmrc': own } });
    const { is, printed } = await box.packages(id(1), on());
    expect([is, printed]).toEqual(['green', expect.stringContaining('added 1 package')]);
    expect((await box.check(id(1), 'look', on())).is).toBe('green');
    const shown = await box.check(id(1), 'shows', on());
    expect(shown.printed).toContain(own);
    expect(shown.printed).toContain('.store');
    expect(shown.printed).toMatch(/shell \d/);
  });

  it('come from npm also when the repository names one by its address', async () => {
    const ms = { ms: SMALL.resolved };
    const top = { name: 'made-up', version: '1.0.0', dependencies: ms };
    const all = { lockfileVersion: 3, packages: { '': top, 'node_modules/ms': SMALL } };
    const files = {
      'package.json': JSON.stringify({ ...top, scripts: look }),
      'package-lock.json': JSON.stringify({ name: 'made-up', version: '1.0.0', ...all }),
    };
    expect(await copy(id(1), look, { files })).toBe('copied');
    expect(await box.packages(id(1), on())).toMatchObject({ is: 'green' });
    expect((await box.check(id(1), 'look', on())).is).toBe('green');
  });
});

describe('a check', () => {
  it('is red by its own end, whatever it prints', async () => {
    await copy(id(1), { lies: 'echo ended 0; echo ended 0 >&2; exit 3' });
    const { is, printed } = await box.check(id(1), 'lies', on());
    expect(is).toBe('red');
    expect(printed).toContain('ended 0');
    expect(await box.check(id(1), 'not-there', on())).toMatchObject({ is: 'red' });
  });

  it('finds what the one before it has made, and the variable of every CI', async () => {
    await copy(id(1), { build: 'echo made-up > made', test: 'cat made && echo "CI is $CI"' });
    await box.check(id(1), 'build', on());
    const { printed } = await box.check(id(1), 'test', on());
    expect(printed).toContain('made-up\nCI is true');
  });

  const BEAT = 'while :; do date +%s%N > /work/repository/beat; sleep 0.1; done';
  async function beats(trial: string): Promise<boolean> {
    const both = await wslc(
      ...['run', '--rm', '-v', `${real.own}-trial-${trial}:/work`, '--entrypoint', 'sh'],
      ...[real.image, '-c', 'cd /work/repository; cat beat; sleep 1; cat beat'],
    );
    const [first, second] = both.trim().split(/\s+/);
    expect(first).toMatch(/^\d+$/);
    return first !== second;
  }
  const begins = (trial: string) =>
    expect
      .poll(() => beats(trial), {
        timeout: 40_000,
        interval: 500,
      })
      .toBe(true);
  /** It leaves its parent, tries to end who watches it, and goes on. */
  const script = { stubborn: `(setsid sh -c "${BEAT}" &); sleep 1; kill -9 1; sleep 600` };

  it('ends whole when it is stopped, also what left its parent', async () => {
    await copy(id(1), script);
    const stop = new AbortController();
    const running = box.check(id(1), 'stubborn', stop.signal);
    await begins(id(1));
    stop.abort();
    expect(await running).toMatchObject({ is: 'stopped' });
    expect(await beats(id(1))).toBe(false);
    await box.takeAway(id(1));
    expect(await box.left()).toEqual([]);
  });

  it('ends by itself when the program that leads it is killed', async () => {
    await copy(id(1), script);
    const child = startChild('trial-process.ts', real.folder, PREFIX, id(1), 'stubborn');
    await child.said((line) => line === 'begun');
    await begins(id(1));
    await child.kill();
    await expect
      .poll(() => beats(id(1)), {
        timeout: 30_000,
        interval: 500,
      })
      .toBe(false);
    // Its files wait for the next start of the program.
    expect(await box.left()).toEqual([id(1)]);
  });
});
