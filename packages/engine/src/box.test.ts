import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type { FromLead } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBox, type Box } from './box.ts';
import { id } from './fixtures/entries.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { markOf } from './lead.ts';

const SESSION = join(import.meta.dirname, 'fixtures/pretend-session.cjs');
const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};

let folder: string;
let cwd: string;
let box: Box;

const says = (what: object) => {
  writeFileSync(join(folder, 'says.json'), JSON.stringify({ session: SESSION, ...what }));
};
const calls = () =>
  readFileSync(join(folder, 'calls.jsonl'), 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as { args: string[]; variables: Record<string, string> });
const OWN = () => `monster-oven-${markOf(cwd).slice(0, 12)}`;
const create = (more: Partial<Parameters<typeof createBox>[0]> = {}) =>
  createBox({ env: { MADE_UP: 'yes' }, cwd, program: process.execPath, ...more });

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-box-'));
  cwd = mkdtempSync(join(tmpdir(), 'monster-oven-box-'));
  prepare(folder, cwd);
  says({});
  box = create();
});
afterEach(() => {
  box.close();
  for (const one of [folder, cwd]) rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

describe('what is there', () => {
  it('is told one by one', async () => {
    expect(await box.canRun()).toBe(true);
    expect([await box.isPrepared(), await box.isSignedIn()]).toEqual([true, true]);
    says({ prepared: false, signedIn: false });
    expect([await box.isPrepared(), await box.isSignedIn()]).toEqual([false, false]);
    says({ fails: 'run' });
    await expect(box.isSignedIn()).rejects.toThrow('refused');
    says({ prepared: false });
    expect(await box.prepare()).toBe(true);
    expect(await box.isPrepared()).toBe(true);
  });

  it('knows one that was made for another version', async () => {
    const images = (...names: readonly [string, string][]) => {
      says({ images: names.map(([Repository, Tag]) => ({ Repository, Tag })) });
    };
    const mine = 'monster-oven-session';
    images([mine, '0123456789ab']);
    expect(await box.wasPrepared()).toBe(true);
    // Of a build that did not end, of a trial, and of another program.
    images([mine, '<none>'], ['monster-oven-try-session', '0123456789ab'], ['node', '24']);
    expect(await box.wasPrepared()).toBe(false);
    says({});
    expect(await box.wasPrepared()).toBe(false);
    says({ fails: 'image' });
    expect(await box.wasPrepared()).toBe(false);
  });

  it('is nothing without the program', async () => {
    box = create({ program: join(cwd, 'not-there') });
    expect(await box.canRun()).toBe(false);
    await expect(box.list()).rejects.toThrow('not started');
  });

  it('is asked of a stand-in that says when', async () => {
    await box.list();
    const when = readFileSync(join(folder, 'when.log'), 'utf8');
    expect(when).toMatch(/^\S+Z wslc list began\n\S+Z wslc list ended\n$/);
  });

  it('is asked with a time limit', async () => {
    says({ never: 'image' });
    box = create({ timeoutMs: 300 });
    await expect(box.isPrepared()).rejects.toThrow('no answer');
  });
});

describe('a container', () => {
  const what = { repository: 7, session: id(1), act: id(2) };

  async function started() {
    const said: FromLead[] = [];
    const led = box.start(what, (one) => said.push(one));
    const made = { model: 'made-up', skill: 'made-up', material: '' };
    led.tell({ do: 'begin', does: 'interview', session: id(1), resume: false, ...made });
    await waitFor(() => {
      expect(said).toEqual([{ is: 'ready' }]);
    });
    return { said, led };
  }

  it('is led by its lines, and is in the list until it is taken away', async () => {
    const { said, led } = await started();
    led.tell({ do: 'say', text: 'made-up' });
    await waitFor(() => {
      expect(said).toHaveLength(2);
    });
    expect(await box.list()).toEqual([what]);
    led.leave();
    await led.ended;
    expect(await box.list()).toEqual([what]);
    await box.end(id(1));
    expect(await box.list()).toEqual([]);
    await box.end(id(1));
  });

  it('is never there twice for one session', async () => {
    await started();
    const again = box.start(what, () => undefined);
    await again.ended;
    expect(await box.list()).toHaveLength(1);
  });

  it('gets nothing of the computer but two volumes, and no variable', async () => {
    await started();
    const { args } = calls().at(-1) ?? { args: [] };
    const given = (name: string) => args.flatMap((arg, at) => (arg === name ? [args[at + 1]] : []));
    expect(given('-v')).toEqual([
      'monster-oven-sign-in:/home/node/.claude',
      `${OWN()}-${id(1)}:/work`,
    ]);
    for (const name of ['-e', '--env', '--env-file', '--mount', '-p', '--network']) {
      expect(given(name)).toEqual([]);
    }
  });

  it('reads the files of its repository, put there with no network', async () => {
    expect(await box.fill(id(1), Buffer.alloc(300_000, 'x'))).toBe(true);
    expect(readFileSync(join(folder, 'volumes', `${OWN()}-${id(1)}`), 'utf8')).toBe('300000');
    expect(calls().at(-1)?.args.join(' ')).toContain('--network none');
    await box.forget(id(1));
    await box.forget(id(1));
    says({ fails: 'run' });
    expect(await box.fill(id(1), Buffer.from('x'))).toBe(false);
  });

  it('forgets all that were of one issue, and never what has another name', async () => {
    const [mine, other] = [
      '00000000-0000-4000-8000-00000000000a',
      '11111111-0000-4000-8000-000000000001',
    ];
    for (const session of [id(1), mine, other]) await box.fill(session, Buffer.from('x'));
    const volumes = () => readdirSync(join(folder, 'volumes')).sort();
    const all = volumes();
    for (const begins of ['', '0', 'sign-in', 'issue-']) await box.forgetAll(begins);
    expect(volumes()).toEqual(all);
    await box.forgetAll(id(1).slice(0, 24));
    expect(volumes()).toEqual(all.filter((name) => !name.includes('-00000000-')));
    expect(volumes()).toContain(`${OWN()}-${other}`);
  });

  it('has the copy of an issue with its plan, put there with no network', async () => {
    const plan = [{ name: '12.PLAN.md', text: 'made-up plan' }];
    expect(await box.fill(id(1), { issue: id(3), plan })).toBe(true);
    const { args } = calls().at(-1) ?? { args: [] };
    const said = args.join(' ');
    expect(said).toContain('--network none');
    expect(said).toContain(`-v ${OWN()}-issue-${id(3)}:/work -v ${OWN()}-${id(1)}:/mine`);
    expect(said).toMatch(/copies\.ts hand$/);
    says({ fails: 'run' });
    expect(await box.fill(id(1), { issue: id(3), plan })).toBe(false);
  });

  it('says when it cannot be taken away', async () => {
    await started();
    says({ fails: 'remove' });
    await expect(box.end(id(1))).rejects.toThrow('refused');
  });

  it('ends with the program that leads it', async () => {
    const { led } = await started();
    box.close();
    await led.ended;
    expect(() => box.start(what, () => undefined)).toThrow('closed');
  });
});

describe('two apps, each with a data folder of its own', () => {
  const what = { repository: 7, session: id(1), act: id(2) };
  const signal = new AbortController().signal;
  const there = () =>
    ['containers', 'volumes'].flatMap((kind) => readdirSync(join(folder, kind))).sort();
  let elsewhere: string;
  let other: Box;

  beforeEach(() => {
    elsewhere = mkdtempSync(join(tmpdir(), 'monster-oven-box-'));
    prepare(folder, elsewhere);
    other = create({ cwd: elsewhere });
  });
  afterEach(() => {
    other.close();
    rmSync(elsewhere, { recursive: true, force: true, maxRetries: 10 });
  });

  async function work(one: Box) {
    await one.fill(id(1), Buffer.from('x'));
    one.start(what, () => undefined);
    await waitFor(async () => {
      expect(await one.list()).toEqual([what]);
    });
    await one.trials.copy(id(3), Buffer.from('x'), signal);
    await one.issues.keep(id(4));
  }
  const seenBy = async (one: Box) => [
    await one.list(),
    await one.trials.left(),
    await one.issues.left(),
  ];

  it('see and take away only what is their own', async () => {
    await work(box);
    const all = there();
    expect(await seenBy(box)).toEqual([[what], [id(3)], [id(4)]]);
    expect(await seenBy(other)).toEqual([[], [], []]);
    await other.forget(id(1));
    await other.forgetAll(id(1).slice(0, 24));
    await other.trials.takeAway(id(3));
    await other.issues.takeAway(id(4));
    expect(there()).toEqual(all);

    // Also with the same ids.
    await work(other);
    await other.forget(id(1));
    await other.trials.takeAway(id(3));
    await other.issues.takeAway(id(4));
    expect(there()).toEqual(all);
  });

  it('find their own again when they are opened again, by any path of the folder', async () => {
    await work(box);
    const again = create({ cwd: `${elsewhere}/../${basename(cwd)}` });
    expect(await seenBy(again)).toEqual([[what], [id(3)], [id(4)]]);
    again.close();
  });

  it('say nothing of where the folder is, and have one sign-in and one image', async () => {
    await work(box);
    await work(other);
    const said = calls().map(({ args }) => args.join(' '));
    for (const one of said)
      for (const at of [cwd, elsewhere]) expect(one).not.toContain(basename(at));
    const inAll = (what: RegExp) => new Set(said.flatMap((one) => one.match(what) ?? []));
    expect(inAll(/\S+:\/home\/node\/\.claude/g)).toEqual(
      new Set(['monster-oven-sign-in:/home/node/.claude']),
    );
    expect(inAll(/\S+-session:\S+/g).size).toBe(1);
  });

  it('leave alone what was made when nothing said whose it was', async () => {
    const labels = `monster-oven=monster-oven,monster-oven.repository=7,monster-oven.session=${id(1)}`;
    writeFileSync(join(folder, 'containers', `monster-oven-${id(1)}`), labels);
    for (const name of ['', 'trial-', 'issue-'])
      writeFileSync(join(folder, 'volumes', `monster-oven-${name}${id(1)}`), '');
    const all = there();
    expect(await seenBy(box)).toEqual([[], [], []]);
    await box.forget(id(1));
    await box.forgetAll(id(1).slice(0, 24));
    await box.trials.takeAway(id(1));
    await box.issues.takeAway(id(1));
    expect(there()).toEqual(all);
  });
});

describe('the window of the sign-in', () => {
  let open: ChildProcess | undefined;
  const signingIn = (more: Partial<Parameters<typeof createBox>[0]> = {}) =>
    create({
      window: ([program = '', ...args], env, at) => {
        open = spawn(program, args, { env, cwd: at, stdio: 'ignore' });
        return open;
      },
      ...more,
    });
  const there = () => readdirSync(join(folder, 'containers'));
  const isOpen = () =>
    waitFor(() => {
      expect(there()).toHaveLength(1);
    });
  afterEach(() => open?.kill('SIGKILL'));

  it('has its container ended when it is closed', async () => {
    box = signingIn();
    const signedIn = box.signIn();
    await isOpen();
    // As the real one, which goes on with nobody at the window.
    open?.kill('SIGKILL');
    await signedIn;
    expect(there()).toEqual([]);
    expect(readdirSync(cwd)).not.toContain('sign-in-open');
  });

  it('is ended with the program, or at its next start when it was killed', async () => {
    box = signingIn();
    const signedIn = box.signIn().catch(() => undefined);
    await isOpen();
    await create().endSignIn();
    expect(there()).toEqual([]);

    writeFileSync(join(folder, 'containers', 'monster-oven-sign-in-of-another'), '');
    open?.kill('SIGKILL');
    await signedIn;
    const again = box.signIn().catch(() => undefined);
    await waitFor(() => {
      expect(there()).toHaveLength(2);
    });
    box.close();
    await waitFor(() => {
      expect(there()).toEqual(['monster-oven-sign-in-of-another']);
    });
    open?.kill('SIGKILL');
    await again;
  });

  it('is left alone when it is not its own', async () => {
    const name = `monster-oven-sign-in-${id(3)}`;
    writeFileSync(join(folder, 'containers', name), '');
    await box.endSignIn();
    writeFileSync(join(cwd, 'sign-in-open'), '--all');
    await box.endSignIn();
    expect(there()).toEqual([name]);
    writeFileSync(join(cwd, 'sign-in-open'), name);
    says({ fails: 'remove' });
    await expect(box.endSignIn()).rejects.toThrow('refused');
    expect(readdirSync(cwd)).toContain('sign-in-open');
  });

  it('does not begin with a warning of Node', async () => {
    box = signingIn();
    const signedIn = box.signIn();
    await isOpen();
    const run = calls().find(({ args }) => args.includes('sign-in'))?.args ?? [];
    expect(run[run.indexOf('-e') + 1]).toBe(
      'NODE_OPTIONS=--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
    );
    open?.kill('SIGKILL');
    await signedIn;
  });
});

it('gives the program only the variables that it was given', async () => {
  // Windows adds some of its own to every process.
  vi.stubEnv('MADE_UP_KEY', 'made-up');
  await box.isPrepared();
  vi.unstubAllEnvs();
  expect(calls()[0]?.variables).toMatchObject({ MADE_UP: 'yes' });
  expect(calls()[0]?.variables).not.toHaveProperty('MADE_UP_KEY');
});
