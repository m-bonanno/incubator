import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FromLead, RunNow } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseReplies } from './fixtures/made-up-github.ts';
import {
  change,
  ISSUE,
  onGitHub,
  openRuns,
  pretendWork,
  TEST,
  WHOLE,
  type Now,
} from './fixtures/made-up-run.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { allWritten } from './whole-file.ts';

const FIRST = 'a'.repeat(40);
const HINT = 'Made up: the lint wants the semicolon';
const BAD = change(5, ...WHOLE.files);
const WHY = 'Made up: the lint asks for a sign that the code does not have';

let dataDir: string;
let made: ReturnType<typeof pretendBox>;
let claude: ReturnType<typeof pretendWork>;
let opened: Awaited<ReturnType<typeof openRuns>>;

const open = async () => {
  const gh = pretendGh({ ...onGitHub(), ...baseReplies(7, 'main', FIRST) });
  opened = await openRuns({ dataDir, made, gh });
  await opened.sessions.look();
};
beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-hint-'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  made = pretendBox();
  claude = pretendWork(made);
  claude.red[BAD.tree] = ['lint'];
  await open();
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
});
afterEach(async () => {
  await opened.close();
  await waitFor(() => {
    expect(opened.runs.isAtWork()).toBe(false);
  });
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
});

const run = () => opened.runs.state().runs[0];
const id = () => run()?.id ?? '';
const again = (hint?: string) => opened.runs.again({ run: id(), ...(hint && { hint }) });
const write = (text: string) => opened.runs.hint({ run: id(), text });
const until = <Is extends RunNow['is']>(is: Is): Promise<Now<Is>> =>
  waitFor(() => {
    const now = run()?.now;
    expect(now?.is).toBe(is);
    return now as Now<Is>;
  });
const why = () => run()?.steps.find(({ what }) => what === 'why');
const reopen = async () => {
  await opened.close();
  await open();
};
/** The change is red twice. */
const twice = async () => {
  claude.gives({ does: TEST }, { does: BAD }, {});
  await opened.runs.begin(ISSUE);
};
const stoppedTwice = async () => {
  await twice();
  return (await until('held')).trouble;
};

describe('after two tries that were not good', () => {
  it('has Claude say once what does not go, with what the program saw', async () => {
    expect(await stoppedTwice()).toEqual({ why: 'failed twice', of: 'checks red', words: WHY });
    expect(claude.others.why.heard).toHaveLength(1);
    for (const words of ['are not green: lint', 'lint printed']) {
      expect(claude.others.why.heard[0]).toContain(words);
    }
    expect(why()?.is).toBe('green');
    expect(run()?.steps.at(-1)?.what).toBe('why');
    expect(run()?.files).toHaveLength(2);
  });

  it('is at work as long as Claude says it, and only then is it for the person', async () => {
    claude.whys({ stays: true });
    await twice();
    await waitFor(() => {
      expect(why()?.is).toBe('running');
    });
    expect(run()?.now.is).toBe('at work');
    await opened.runs.pause({ run: id() });
    expect((await until('held')).trouble).toEqual({ why: 'failed twice', of: 'checks red' });
    expect(why()?.is).toBe('stopped');
  });

  it('does not end what the person has begun again, once its own time is over', async () => {
    const time = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(time.signal);
    await stoppedTwice();
    claude.gives({ stays: true });
    await again(HINT);
    await waitFor(() => {
      expect(claude.heard.at(-1)).toContain(HINT);
    });
    const ends = made.box.end.mock.calls.length;
    time.abort();
    await allWritten();
    expect(made.box.end.mock.calls).toHaveLength(ends);
    expect(run()?.now.is).toBe('at work');
  });

  it('has said it, when it is paused only after that', async () => {
    claude.whys({ says: [{ is: 'told why', words: WHY }], stays: true });
    await twice();
    await waitFor(() => {
      expect(claude.others.why.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    expect((await until('held')).trouble).toMatchObject({ words: WHY });
    expect(why()?.is).toBe('green');
  });

  it('makes nothing up when Claude does not say it', async () => {
    claude.whys({});
    expect(await stoppedTwice()).toEqual({ why: 'failed twice', of: 'checks red' });
    expect(why()?.is).toBe('stopped');
  });

  it('is as it was without those words when the program is closed meanwhile', async () => {
    claude.whys({ stays: true });
    await twice();
    await waitFor(() => {
      expect(claude.others.why.heard).toHaveLength(1);
    });
    await reopen();
    expect(run()?.now).toEqual({ is: 'held', trouble: { why: 'failed twice', of: 'checks red' } });
  });

  it('keeps the words when the program is closed after them', async () => {
    await stoppedTwice();
    await reopen();
    expect(run()?.now).toMatchObject({ trouble: { words: WHY } });
    expect(run()?.steps.at(-1)).toMatchObject({ what: 'why', is: 'green' });
  });

  it('goes on in the same session with the hint, and with what was red', async () => {
    await stoppedTwice();
    claude.gives({ does: WHOLE });
    await again(HINT);
    await until('ready');
    expect(claude.heard.at(-1)).toContain(`> ${HINT}`);
    expect(claude.heard.at(-1)).toContain('are not green: lint');
    expect(claude.heard.at(-1)).toContain('lint printed');
    expect(why()).toBeUndefined();
  });

  it('goes on as before when nothing is written', async () => {
    await stoppedTwice();
    const before = claude.heard.at(-1);
    claude.gives({ does: WHOLE });
    await again();
    await until('ready');
    expect(claude.heard.at(-1)).toBe(before);
  });
});

describe('a hint that is being written', () => {
  it('is there after the program was closed, and goes away once it is given', async () => {
    await stoppedTwice();
    await write(HINT);
    await reopen();
    expect(run()?.hint).toBe(HINT);
    claude.gives({ stays: true });
    await again(HINT);
    await until('at work');
    expect(run()).not.toHaveProperty('hint');
    await write('Made up: too late');
    expect(run()).not.toHaveProperty('hint');
  });

  it('is not lost by a kill once it is given', async () => {
    await stoppedTwice();
    claude.gives({ stays: true });
    await again(HINT);
    await allWritten();
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).toContain(HINT);
  });

  it('is nothing for a work that did not stop so', async () => {
    claude.gives({ stays: true });
    await opened.runs.begin(ISSUE);
    await until('at work');
    await opened.runs.pause({ run: id() });
    await until('held');
    await write(HINT);
    expect(run()).not.toHaveProperty('hint');
  });

  it('is given to Claude also when the work was put aside, and is begun from there', async () => {
    await stoppedTwice();
    await write(HINT);
    await opened.runs.stop({ run: id() });
    await until('stopped');
    // The last of what was typed can come after the press.
    await write(`${HINT}, at the end`);
    const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
    await opened.next.mark({ seen, size: 'short', after: null });
    claude.gives({ does: WHOLE });
    await opened.runs.begin({ ...ISSUE, from: 'there' });
    await until('ready');
    expect(claude.heard.at(-1)).toContain(`> ${HINT}, at the end`);
  });
});

it('is given too where Claude stopped by itself, which has said why already', async () => {
  const gaveUp = { why: 'blocked', words: 'Made up: there are two doors' } as const;
  const says: FromLead[] = [{ is: 'gave up', gaveUp }];
  claude.gives({ does: TEST }, { says });
  await opened.runs.begin(ISSUE);
  await until('held');
  expect(claude.others.why.heard).toEqual([]);
  claude.gives({ does: WHOLE });
  await again(HINT);
  await until('ready');
  expect(claude.heard.at(-1)).toContain(`> ${HINT}`);
});

it('puts the words of a hint in the field too, when the person goes back to how it was', async () => {
  claude.gives({ does: TEST }, { does: WHOLE });
  await opened.runs.begin(ISSUE);
  await until('ready');
  claude.gives({ does: BAD }, {});
  await opened.runs.ask({ run: id(), text: 'Made up: darker' });
  await until('held');
  await write(HINT);
  await opened.runs.back({ run: id() });
  expect(run()?.unsent).toBe(`Made up: darker\n\n${HINT}`);
  expect(run()).not.toHaveProperty('hint');
  expect(why()).toBeUndefined();
});
