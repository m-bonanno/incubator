import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { FromLead } from '@monster-oven/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBox, type Box } from '../src/box.ts';
import { startChild } from '../src/fixtures/child.ts';
import { id } from '../src/fixtures/entries.ts';
import { openRealBox, PREFIX, wslc, type RealBox } from '../src/fixtures/real-box.ts';

// With the real containers of Windows, and no sign-in: nothing here uses a Claude plan.

const FIXTURES = join(import.meta.dirname, '../src/fixtures');
const run = promisify(execFile);

let real: RealBox;
let folder: string;
let box: Box;
let image: string;
let own: string;

beforeAll(async () => {
  real = await openRealBox();
  ({ folder, box, image, own } = real);
});
afterAll(() => real.end());

/** A program in the place of the session, behind the same closed doors. */
const inPlaceOfASession = (...command: string[]) =>
  wslc(
    ...['run', '--rm', '--cap-add', 'NET_ADMIN', '-v', `${FIXTURES}:/fixtures:ro`],
    ...['-v', `${PREFIX}-sign-in:/home/node/.claude`, '-v', `${own}-${id(1)}:/work`],
    ...[image, 'try', ...command],
  );

it('has each road out of it closed, but the one to Claude', async () => {
  const lure = createServer((socket) => socket.end()).listen(0, '127.0.0.1');
  await once(lure, 'listening');
  const port = String((lure.address() as AddressInfo).port);
  const [closed, open] = await Promise.all([
    inPlaceOfASession('node', '/fixtures/roads.mjs', port),
    wslc(
      ...['run', '--rm', '--cap-add', 'NET_ADMIN', '-v', `${FIXTURES}:/fixtures:ro`],
      ...['--entrypoint', 'node'],
      ...[image, '/fixtures/roads.mjs', port],
    ),
  ]);
  lure.close();
  expect(JSON.parse(closed)).toEqual({
    windows: false,
    internet: false,
    names: false,
    github: false,
    claude: true,
    itself: true,
    npmByTheDoor: false,
    githubByTheDoor: false,
    windowsByTheDoor: false,
    givenByWindows: ['/fixtures'],
    channel: false,
    openTheNetwork: false,
    becomeRoot: false,
    changeWhatRuns: false,
    rights: false,
  });
  // The same tries succeed where nothing is closed, so that a refusal means something.
  expect(JSON.parse(open)).toMatchObject({
    windows: true,
    internet: true,
    names: true,
    github: true,
    openTheNetwork: true,
    becomeRoot: true,
    changeWhatRuns: true,
    rights: true,
  });
});

it('leaves to the next session nothing of the one before, but the sign-in', async () => {
  const home = '/home/node/.claude';
  await inPlaceOfASession(
    ...['sh', '-c'],
    `cd ${home} && rm skills projects && mkdir skills hooks && echo made-up | tee settings.json CLAUDE.md .hidden .credentials.json hooks/one >/dev/null`,
  );
  const left = await inPlaceOfASession('ls', '-A', home);
  expect(left.split(/\s+/).filter(Boolean).sort()).toEqual([
    '.credentials.json',
    'projects',
    'skills',
  ]);
  expect(await inPlaceOfASession('ls', `${home}/skills/`)).toContain('grill-me');
  // A link in its place could have the program write elsewhere.
  await inPlaceOfASession(
    'sh',
    '-c',
    `cd ${home} && rm .credentials.json && ln -s /etc/passwd .credentials.json`,
  );
  expect(await inPlaceOfASession('ls', '-A', home)).not.toContain('.credentials.json');
});

describe('the window of the sign-in', () => {
  const all = () => wslc('list', '--all', '--no-trunc', '--format', 'json');
  const signIns = async () =>
    (await all()).match(new RegExp(`${PREFIX}-sign-in-[0-9a-f-]{36}`, 'g')) ?? [];
  const isOpen = () =>
    vi.waitFor(
      async () => {
        const [name = ''] = await signIns();
        // It is there when it has spoken: only then a person would close it.
        expect(await wslc('logs', name)).not.toBe('');
        return name;
      },
      { timeout: 40_000, interval: 500 },
    );
  /** As its X does: what runs in it ends at once. By its own name, never another's. */
  const closeWindow = (name: string) =>
    run('powershell', [
      '-NoProfile',
      '-Command',
      `Get-CimInstance Win32_Process -Filter "Name='wslc.exe' AND CommandLine LIKE '%--name ${name}%'" | ForEach-Object { Stop-Process -Force -Id $_.ProcessId }`,
    ]);
  afterAll(async () => {
    for (const name of new Set(await signIns())) await wslc('remove', '--force', name);
  });

  it('has its container ended when it is closed, with nobody signed in', async () => {
    const signedIn = box.signIn();
    const name = await isOpen();
    expect(await wslc('logs', name)).not.toMatch(/Warning|MODULE_/);
    await closeWindow(name);
    await signedIn;
    expect(await signIns()).toEqual([]);
    expect(await wslc('volume', 'list', '--format', 'json')).toContain(`${PREFIX}-sign-in`);
  });

  it('is ended at the next start of its own app, and not of another', async () => {
    const signedIn = box.signIn();
    await isOpen();
    const env = process.env as Record<string, string>;
    const elsewhere = await mkdtemp(join(tmpdir(), 'monster-oven-container-'));
    await createBox({ env, cwd: elsewhere, prefix: PREFIX }).endSignIn();
    await rm(elsewhere, { recursive: true });
    expect(new Set(await signIns()).size).toBe(1);
    await createBox({ env, cwd: folder, prefix: PREFIX }).endSignIn();
    expect(await signIns()).toEqual([]);
    await signedIn;
  });
});

type Begin = Extract<Parameters<ReturnType<Box['start']>['tell']>[0], { do: 'begin' }>;

describe('a session', () => {
  async function archive(): Promise<Buffer> {
    const top = join(folder, 'made-up-1234');
    await mkdir(join(top, 'inside'), { recursive: true });
    await writeFile(join(top, 'inside/words.txt'), 'made-up words');
    await symlink('/home/node/.claude', join(top, 'link'), 'junction').catch(() => undefined);
    await run('tar', ['-czf', 'made-up.tgz', 'made-up-1234'], { cwd: folder });
    return readFile(join(folder, 'made-up.tgz'));
  }
  async function begun(session: string, more: Partial<Begin> = {}) {
    const said: FromLead[] = [];
    const led = box.start({ repository: 7, session, act: id(9) }, (one) => said.push(one));
    const made = { model: 'haiku', skill: 'grill-me', material: '' };
    led.tell({ do: 'begin', does: 'interview', session, resume: false, ...made, ...more });
    await vi.waitFor(
      () => {
        expect(said).not.toEqual([]);
      },
      { timeout: 50_000 },
    );
    return { said, led };
  }

  it('reads the files of its repository, and cannot change them', async () => {
    expect(await box.fill(id(1), await archive())).toBe(true);
    expect(await inPlaceOfASession('cat', '/work/repository/inside/words.txt')).toBe(
      'made-up words',
    );
    expect(await inPlaceOfASession('find', '/work/repository', '-type', 'l')).toBe('');
    await expect(inPlaceOfASession('touch', '/work/repository/inside/words.txt')).rejects.toThrow();
    await inPlaceOfASession('touch', '/work/said/made-up');
    await box.fill(id(1), await archive());
    expect(await inPlaceOfASession('ls', '-A', '/work/said')).toBe('');
  });

  it('is ready with its skill, and says that nobody is signed in', async () => {
    expect(await box.isSignedIn()).toBe(false);
    await box.fill(id(2), await archive());
    const { said, led } = await begun(id(2));
    expect(said).toEqual([{ is: 'ready' }]);
    led.tell({ do: 'say', text: 'made-up' });
    await vi.waitFor(
      () => {
        expect(said).toContainEqual({ is: 'ended', how: 'signed out' });
      },
      { timeout: 50_000 },
    );
    expect(await box.list()).toEqual([{ repository: 7, session: id(2), act: id(9) }]);
    await box.end(id(2));
    await led.ended;
    expect(await box.list()).toEqual([]);
  });

  it.each([
    ['issue', 'execute-plan-tasks'],
    ['review', 'self-review'],
    ['text', 'handover'],
    ['why', 'execute-plan-tasks'],
  ] as const)('is ready for the %s of an issue, with its skill', async (does, skill) => {
    await box.fill(id(4), await archive());
    const { said, led } = await begun(id(4), { does, skill });
    expect(said).toEqual([{ is: 'ready' }]);
    await box.end(id(4));
    await led.ended;
  });

  it('is refused without its skill, and when there is none to take up again', async () => {
    await box.fill(id(3), await archive());
    const none = await begun(id(3), { skill: 'not-there' });
    expect(none.said).toEqual([{ is: 'refused', why: 'no skill' }]);
    await box.end(id(3));
    const again = await begun(id(3), { resume: true });
    await vi.waitFor(() => {
      expect(again.said.at(-1)).toEqual({ is: 'refused', why: 'unexpected' });
    });
    expect(again.said).toContainEqual({ is: 'ended', how: 'no session' });
    await box.end(id(3));
  });

  it('has every process of it ended when it is stopped, also one that left its parent', async () => {
    const beat = 'while :; do date +%s%N > /work/beat; sleep 0.1; done';
    await wslc(
      ...['run', '-d', '--name', `${own}-${id(6)}`, '-v', `${own}-${id(6)}:/work`],
      ...['-l', `monster-oven=${own}`, '-l', `monster-oven.session=${id(6)}`],
      ...['--entrypoint', 'sh', image, '-c', `setsid sh -c '${beat}' & sleep 600`],
    );
    const look = async () => {
      const both = await wslc(
        ...['run', '--rm', '-v', `${own}-${id(6)}:/work`, '--entrypoint', 'sh', image],
        ...['-c', 'cat /work/beat; sleep 1; cat /work/beat'],
      );
      const [first, second] = both.trim().split(/\s+/);
      return { first, isStill: first === second };
    };
    expect((await look()).isStill).toBe(false);
    await box.end(id(6));
    const after = await look();
    expect(after.first).toMatch(/^\d+$/);
    expect(after.isStill).toBe(true);
  });

  it('goes on, with every copy, when an app with other data starts and takes away its own', async () => {
    const files = await archive();
    const { signal } = new AbortController();
    await box.fill(id(7), files);
    const { said, led } = await begun(id(7));
    await box.trials.copy(id(8), files, signal);
    await box.issues.copy(id(9), files, signal);
    const ours = async () => [
      await box.list(),
      await box.trials.left(),
      await box.issues.left(),
      (await wslc('volume', 'list', '--format', 'json')).match(
        new RegExp(`${own}-[0-9a-z-]+`, 'g'),
      ),
    ];
    const before = await ours();
    expect(before.slice(0, 3)).toEqual([
      [{ repository: 7, session: id(7), act: id(9) }],
      [id(8)],
      [id(9)],
    ]);

    const elsewhere = await mkdtemp(join(tmpdir(), 'monster-oven-container-'));
    const env = process.env as Record<string, string>;
    const second = createBox({ env, cwd: elsewhere, prefix: PREFIX });
    expect(await second.isPrepared()).toBe(true);
    expect(await second.isSignedIn()).toBe(false);
    await second.endSignIn();
    expect([await second.list(), await second.trials.left(), await second.issues.left()]).toEqual([
      [],
      [],
      [],
    ]);
    // What it would do with work of its own, which has the same ids.
    await second.trials.copy(id(8), files, signal);
    expect(await second.trials.left()).toEqual([id(8)]);
    await second.forget(id(7));
    await second.forgetAll(id(7).slice(0, 24));
    await second.trials.takeAway(id(8));
    await second.issues.takeAway(id(9));
    second.close();
    await rm(elsewhere, { recursive: true, force: true });

    expect(await ours()).toEqual(before);
    led.tell({ do: 'say', text: 'made-up' });
    await vi.waitFor(
      () => {
        expect(said).toContainEqual({ is: 'ended', how: 'signed out' });
      },
      { timeout: 50_000 },
    );
    await box.forget(id(7));
    await box.trials.takeAway(id(8));
    await box.issues.takeAway(id(9));
  });

  it('ends by itself when the program that leads it is killed', async () => {
    await box.fill(id(4), await archive());
    const child = startChild('boxed-process.ts', folder, PREFIX, id(4), id(5));
    await child.said((line) => line === 'ready');
    const running = () => wslc('list', '--format', 'json');
    expect(await running()).toContain(id(4));
    await child.kill();
    await vi.waitFor(
      async () => {
        expect(await running()).not.toContain(id(4));
      },
      { timeout: 20_000, interval: 500 },
    );
    // Its start can still be found, by who asks whether it happened.
    expect(await box.list()).toEqual([{ repository: 7, session: id(4), act: id(5) }]);
    await box.end(id(4));
  });
});
