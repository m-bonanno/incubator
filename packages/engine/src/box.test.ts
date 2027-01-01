import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FromLead } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBox, type Box } from './box.ts';
import { id } from './fixtures/entries.ts';
import { waitFor } from './fixtures/wait-for.ts';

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

  it('is nothing without the program', async () => {
    box = create({ program: join(cwd, 'not-there') });
    expect(await box.canRun()).toBe(false);
    await expect(box.list()).rejects.toThrow('not started');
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
      `monster-oven-${id(1)}:/work`,
    ]);
    for (const name of ['-e', '--env', '--env-file', '--mount', '-p', '--network']) {
      expect(given(name)).toEqual([]);
    }
  });

  it('reads the files of its repository, put there with no network', async () => {
    expect(await box.fill(id(1), Buffer.alloc(300_000, 'x'))).toBe(true);
    expect(readFileSync(join(folder, 'volumes', `monster-oven-${id(1)}`), 'utf8')).toBe('300000');
    expect(calls().at(-1)?.args.join(' ')).toContain('--network none');
    await box.forget(id(1));
    await box.forget(id(1));
    says({ fails: 'run' });
    expect(await box.fill(id(1), Buffer.from('x'))).toBe(false);
  });

  it('has the copy of an issue with its plan, put there with no network', async () => {
    const plan = { name: '12.PLAN.md', text: 'made-up plan' };
    expect(await box.fill(id(1), { issue: id(3), plan })).toBe(true);
    const { args } = calls().at(-1) ?? { args: [] };
    const said = args.join(' ');
    expect(said).toContain('--network none');
    expect(said).toContain(`-v monster-oven-issue-${id(3)}:/work -v monster-oven-${id(1)}:/mine`);
    expect(said).toMatch(/copies\.ts hand 12\.PLAN\.md$/);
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

it('gives the program only the variables that it was given', async () => {
  // Windows adds some of its own to every process.
  vi.stubEnv('MADE_UP_KEY', 'made-up');
  await box.isPrepared();
  vi.unstubAllEnvs();
  expect(calls()[0]?.variables).toMatchObject({ MADE_UP: 'yes' });
  expect(calls()[0]?.variables).not.toHaveProperty('MADE_UP_KEY');
});
