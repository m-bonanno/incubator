import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBox } from './box.ts';
import { id } from './fixtures/entries.ts';
import { createTrialBox, TRIAL_LIMITS, type TrialBox } from './trial-box.ts';
import { createWslc, type Wslc } from './wslc.ts';

// Each step is a process, on a computer that can be busy.
vi.setConfig({ testTimeout: 60_000 });
const { prepare } = createRequire(import.meta.url)('./fixtures/pretend-wslc.cjs') as {
  prepare: (folder: string, cwd: string) => void;
};

let folder: string;
let cwd: string;
let wslc: Wslc;
let box: TrialBox;
const on = () => new AbortController().signal;
const files = Buffer.alloc(300_000, 'x');

const says = (what: object) => {
  writeFileSync(join(folder, 'says.json'), JSON.stringify(what));
};
const calls = () =>
  readFileSync(join(folder, 'calls.jsonl'), 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => (JSON.parse(line) as { args: string[] }).args);
const there = () => ['containers', 'volumes'].map((kind) => readdirSync(join(folder, kind)).length);
const create = (limits: Partial<typeof TRIAL_LIMITS> = {}) =>
  createTrialBox({
    ...{ wslc, image: 'made-up', prefix: 'made-up' },
    limits: { ...TRIAL_LIMITS, ...limits },
  });

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'monster-oven-trial-'));
  cwd = mkdtempSync(join(tmpdir(), 'monster-oven-trial-'));
  prepare(folder, cwd);
  wslc = createWslc({ env: {}, cwd, program: process.execPath, timeoutMs: 20_000 });
  box = create();
});
afterEach(() => {
  wslc.close();
  for (const one of [folder, cwd]) rmSync(one, { recursive: true, force: true, maxRetries: 10 });
});

it('gives the copies of an issue more time than a question to `wslc`', async () => {
  const must = vi.fn((..._: Parameters<Wslc['must']>) =>
    Promise.resolve(JSON.stringify({ tree: 'a'.repeat(40), files: [] })),
  );
  must.mockResolvedValueOnce('a'.repeat(40));
  const issues = createTrialBox({
    ...{ wslc: { ...wslc, must }, image: 'made-up', prefix: 'made-up', kind: 'issue' },
  });
  await issues.keep(id(1));
  await issues.read(id(1), id(1));
  await issues.put(id(1), 'a'.repeat(40));
  expect(must.mock.calls.map(([, , ms]) => ms)).toEqual(Array(3).fill(TRIAL_LIMITS.copyMs));
});

describe('the files', () => {
  it('are copied with no network', async () => {
    expect(await box.copy(id(1), files, on())).toBe('copied');
    expect(calls()[0]?.join(' ')).toContain('--network none');
    expect(there()).toEqual([0, 1]);
  });

  it.each([
    [3, 'no lockfile'],
    [4, 'other packages'],
    [1, 'not copied'],
    [125, 'not copied'],
  ])('that end with %i are %s', async (code, why) => {
    says({ trial: { copy: { code } } });
    expect(await box.copy(id(1), files, on())).toBe(why);
  });
});

describe('a command', () => {
  it('says how it ended, and the end of what it printed', async () => {
    says({ trial: { lint: { code: 2, prints: 'one\ntwo\n' } } });
    expect(await box.packages(id(1), on())).toEqual({ is: 'green', printed: '' });
    expect(await box.check(id(1), 'lint', on())).toEqual({ is: 'red', printed: 'one\ntwo' });
  });

  it('is not green nor red when it did not say how it ended', async () => {
    says({ trial: { lint: { silent: true }, test: { prints: 'ended 0\n', silent: true } } });
    expect(await box.check(id(1), 'lint', on())).toMatchObject({ is: 'unclear' });
    expect(await box.check(id(1), 'test', on())).toMatchObject({ is: 'unclear' });
  });

  it('ends within its time', async () => {
    says({ trial: { test: { waits: true, prints: 'made-up' } } });
    box = create({ checkMs: 1_500 });
    expect(await box.check(id(1), 'test', on())).toEqual({ is: 'too long', printed: 'made-up' });
    expect(there()).toEqual([0, 1]);
  });

  it('ends when it is stopped, also before it began', async () => {
    says({ trial: { test: { waits: true } } });
    const stop = new AbortController();
    const running = box.check(id(1), 'test', stop.signal);
    await expect.poll(() => there()[0], { timeout: 15_000 }).toBe(1);
    stop.abort();
    expect(await running).toMatchObject({ is: 'stopped' });
    expect(await box.check(id(1), 'test', stop.signal)).toMatchObject({ is: 'stopped' });
    expect(await box.copy(id(1), files, stop.signal)).toBe('stopped');
  });

  it('gets nothing of the computer but the volume of its trial, and no sign-in', async () => {
    await box.copy(id(1), files, on());
    await box.packages(id(1), on());
    await box.check(id(1), 'lint', on());
    const given = (args: readonly string[], name: string) =>
      args.flatMap((arg, at) => (arg === name ? [args[at + 1]] : []));
    expect(calls()).toHaveLength(3);
    for (const args of calls()) {
      expect(given(args, '-v')).toEqual([`made-up-trial-${id(1)}:/work`]);
      for (const name of ['-e', '--env', '--env-file', '--mount', '-p'])
        expect(given(args, name)).toEqual([]);
    }
    expect(calls().map((args) => given(args, '--network'))).toEqual([['none'], [], ['none']]);
    expect(calls().map((args) => given(args, '--cap-add'))).toEqual([[], ['NET_ADMIN'], []]);
  });

  it('is a failure when the program is not there', async () => {
    wslc = createWslc({ env: {}, cwd, program: join(cwd, 'not-there'), timeoutMs: 20_000 });
    await expect(create().check(id(1), 'lint', on())).rejects.toThrow('not started');
  });
});

describe('what is left', () => {
  it('is told and taken away, and is not that of a session', async () => {
    says({ trial: { test: { waits: true } } });
    await box.copy(id(1), files, on());
    const running = box.check(id(2), 'test', on());
    await expect.poll(() => there()[0], { timeout: 15_000 }).toBe(1);
    const sessions = createBox({ env: {}, cwd, program: process.execPath, prefix: 'made-up' });
    await sessions.fill(id(3), files);
    expect((await box.left()).toSorted()).toEqual([id(1), id(2)]);
    expect(await sessions.list()).toEqual([]);

    await box.takeAway(id(1));
    await box.takeAway(id(2));
    expect(await box.left()).toEqual([]);
    expect(there()).toEqual([0, 1]);
    await box.takeAway(id(2));
    wslc.close();
    await running;
  });

  it('is told when it cannot be taken away', async () => {
    await box.copy(id(1), files, on());
    says({ fails: 'volume' });
    await expect(box.takeAway(id(1))).rejects.toThrow('refused');
  });
});

describe('the copies of an issue', () => {
  const issue = () =>
    createTrialBox({ ...{ wslc, image: 'made-up', prefix: 'made-up' }, kind: 'issue' });
  const change = { tree: '1'.repeat(40), files: [] };

  it('are kept, filled and read with no network, by the program alone', async () => {
    const mine = issue();
    writeFileSync(join(folder, 'volumes', `made-up-${id(2)}`), JSON.stringify({ change }));
    await mine.keep(id(1));
    await mine.keepPackages(id(1));
    await mine.put(id(1), change.tree);
    expect(await mine.read(id(1), id(2))).toEqual(change);
    await mine.read(id(1), id(2), change.tree);
    const asked = calls().map((args) => args.join(' '));
    for (const one of asked) expect(one).toContain('--network none --entrypoint node');
    expect(asked.map((one) => one.split('copies.ts ')[1])).toEqual([
      ...['keep files', 'keep packages', `put ${change.tree}`, 'read', `read ${change.tree}`],
    ]);
    expect(asked[3]).toContain(`-v made-up-${id(2)}:/mine:ro`);
  });

  it('are not believed when they are not as agreed', async () => {
    writeFileSync(join(folder, 'volumes', `made-up-${id(2)}`), '{"change":{"tree":"--help"}}');
    await expect(issue().read(id(1), id(2))).rejects.toThrow('unexpected');
  });

  it('go to Claude by one that is found again and ended, when the program was killed', async () => {
    const plan = [{ name: '12.PLAN.md', text: 'made-up plan' }];
    expect(await issue().hand(id(1), id(2), { plan })).toBe(true);
    const { args } = { args: calls().at(-1) ?? [] };
    expect(args.join(' ')).toContain(
      `--name made-up-issue-${id(1)} -l monster-oven.issues=made-up`,
    );
    expect(args.join(' ')).toContain(`-v made-up-${id(2)}:/mine`);
  });

  it('are not those of a trial', async () => {
    await issue().keep(id(1));
    expect([await box.left(), await issue().left()]).toEqual([[], [id(1)]]);
    await box.takeAway(id(1));
    expect(there()).toEqual([0, 1]);
    await issue().end(id(1));
    await issue().takeAway(id(1));
    expect(there()).toEqual([0, 0]);
  });
});
