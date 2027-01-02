import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunNow, RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import { toldOf } from './fixtures/made-up-objects.cjs';
import { answerOf, remoteWith, type Remote } from './fixtures/made-up-remote.cjs';
import { issueReply, type MadeUpIssue } from './fixtures/made-up-github.ts';
import { changed, ISSUE, onGitHub, openRuns, type Now } from './fixtures/made-up-run.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { GhFailure, type Answer } from './gh.ts';
import type { KeptRun } from './run-file.ts';

const RUN = '3f9a1c2b-0000-4000-8000-000000000001';
const BRANCH = '12-round-the-total-3f9a1c2b';
const BEFORE = { 'src/a.ts': 'one\n', 'README.md': 'Made up\n' };
const AFTER = { ...BEFORE, 'src/a.ts': 'two\n' };
const { told, tree } = toldOf(BEFORE, AFTER);
const PULL = { title: 'Round the total', body: 'Made-up words.\n\nCloses #12\n' };
const STEPS = [
  ...['copy', 'packages', 'before lint', 'before test', 'test', 'fails', 'change', 'after lint'],
  ...['after test', 'review', 'fails again', 'last lint', 'last test', 'text'],
].map((step) => {
  const [what = '', name] = step === 'fails again' ? [step] : step.split(' ');
  return { what, ...(name && { name }), is: 'green' };
}) as KeptRun['steps'];
const READY: KeptRun = {
  ...{ ...ISSUE, id: RUN, title: 'Made-up issue', url: 'https://github.com/acme/made-up-shop' },
  ...{ name: 'acme/made-up-shop', body: 'Made-up text', base: 'main', commit: 'a'.repeat(40) },
  ...{ checks: ['lint', 'test'], at: 'ready', steps: STEPS },
  ...{ filled: true, begun: true, told: false, missed: 0 },
  ...{ files: [changed('src/a.ts')], tree, copied: told.base, pull: PULL },
};

const ACCOUNT = 'made-up-person';
const READ = { readAt: 1, account: ACCOUNT, pulls: { total: 0, list: [] } };

let dataDir: string;
let remote: Remote;
let made: ReturnType<typeof pretendBox>;
let opened: Awaited<ReturnType<typeof openRuns>>;
/** What happens to a call before GitHub has it. */
let first: (call: Call) => Answer | undefined;
/** What happens once GitHub has done it, and before it answers. */
let late: (call: Call) => Promise<void>;
let own: string[];

async function open(has?: object): Promise<void> {
  made = pretendBox();
  made.box.issues.outgoing.mockResolvedValue(told);
  const gh = pretendGh(onGitHub());
  const ask = async (call: Call): Promise<Answer> => {
    const early = first(call);
    if (early) return early;
    const reply = answerOf(remote, call.args, call.input);
    if (!reply) return gh.ask(call);
    await late(call);
    const { status = 200, body } = structuredClone(reply) as { status?: number; body: unknown };
    return { status, headers: new Map(), body };
  };
  opened = await openRuns({ dataDir, made, gh: { ...gh, ask }, own, has: { open: READ, ...has } });
}
const kept = (run: KeptRun) => {
  writeFileSync(join(dataDir, 'run.json'), JSON.stringify({ version: 1, runs: [run], gone: [] }));
};

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-out-'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  remote = remoteWith({ id: 7, files: BEFORE });
  first = () => undefined;
  late = () => Promise.resolve();
  own = [];
  kept(READY);
  await open();
});
afterEach(async () => {
  await opened.close();
  vi.restoreAllMocks();
  // What was being written ends meanwhile, so the wait is not one that holds it.
  await rm(dataDir, { recursive: true, force: true, maxRetries: 10 });
});

const run = () => opened.runs.state().runs[0];
const send = (notPrivate = false) => opened.runs.send({ run: RUN, notPrivate, account: ACCOUNT });
const until = <Is extends RunNow['is']>(is: Is): Promise<Now<Is>> =>
  waitFor(() => {
    const now = run()?.now;
    expect(now?.is).toBe(is);
    return now as Now<Is>;
  });
const held = async (): Promise<RunTrouble> => (await until('held')).trouble;
/** Those on GitHub, which come after all the others. */
const sent = () =>
  run()
    ?.steps.slice(-3)
    .map(({ what, is }) => `${what} ${is}`);
/** What the read of GitHub gives, with these pull requests open. */
const reads = (readAt: number, ...numbers: readonly number[]) => {
  const list = numbers.map((number) => ({ number }));
  const open = { ...READ, readAt, pulls: { total: list.length, list } } as unknown;
  opened.has({ open });
};

describe('a change that is ready', () => {
  it('shows all that would be public, and sends nothing by itself', () => {
    expect(run()).toMatchObject({
      now: { is: 'ready' },
      pull: PULL,
      out: { branch: BRANCH, found: [], account: ACCOUNT },
    });
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });

  it('is a pull request after one press, and after two', async () => {
    await Promise.all([send(), send()]);
    await send();
    expect(await until('opened')).toEqual({
      ...{ is: 'opened', number: 300 },
      url: 'https://github.com/acme/made-up-shop/pull/300',
    });
    expect(sent()).toEqual(['branch green', 'commit green', 'pull green']);
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
    expect(remote.pulls).toMatchObject([{ ...PULL, head: BRANCH, base: 'main' }]);
  });

  it('says that it goes out while it does, and at what', async () => {
    const answers = Promise.withResolvers<undefined>();
    const real = made.box.issues.outgoing;
    await send();
    real.mockImplementation(async () => {
      await answers.promise;
      return told;
    });
    await waitFor(() => {
      expect(sent()).toEqual(['branch green', 'commit running', 'pull waiting']);
    });
    expect(run()?.now).toEqual({ is: 'sending' });
    answers.resolve(undefined);
    await until('opened');
  });

  it('cannot go without its text, nor when it is at work, stopped or taken off', async () => {
    const all: readonly [Partial<KeptRun>, string][] = [
      [{ pull: undefined } as never, 'moved on'],
      [{ at: 'change' }, 'moved on'],
      [{ stopped: 'kept' }, 'moved on'],
      [{ trouble: { why: 'cannot send', of: 'mode', files: ['a'] } }, 'moved on'],
    ];
    for (const [more, why] of all) {
      await opened.close();
      kept({ ...READY, ...more });
      await open();
      await expect(send()).rejects.toThrow(why);
    }
    await opened.close();
    kept(READY);
    await open();
    opened.has({ changes: [{}] });
    await expect(send()).rejects.toThrow('to confirm');
    opened.now.repositories = [];
    await expect(send()).rejects.toThrow('not listed');
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });
});

it('has its branch called as it was when the work began, whatever the profile says now', async () => {
  await opened.close();
  kept({ ...READY, names: 'conventional', pull: { ...PULL, title: 'fix: round the total' } });
  await open();
  expect(run()?.out?.branch).toBe('fix/12-round-the-total-3f9a1c2b');
});

describe('what is private', () => {
  beforeEach(async () => {
    await opened.close();
    own = ['gino'];
    kept({ ...READY, pull: { ...PULL, body: 'As gino asked.\n\nCloses #12\n' } });
    await open();
  });
  const FOUND = [{ where: 'text', found: [{ kind: 'computer', text: 'gino' }] }];

  it('is asked first, and nothing leaves', async () => {
    await expect(send()).rejects.toThrow('private');
    expect(run()).toMatchObject({ now: { is: 'ready' }, out: { found: FOUND } });
    expect(Object.keys(remote.refs)).toEqual(['main']);
    await opened.close();
    await open();
    expect(run()).toMatchObject({ now: { is: 'ready' }, out: { found: FOUND } });
  });

  it('goes when the person says that it is not', async () => {
    await expect(send()).rejects.toThrow('private');
    await send(true);
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
  });

  it('is asked again when it is not what the person was shown', async () => {
    await expect(send()).rejects.toThrow('private');
    await opened.close();
    const { runs } = JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as {
      runs: [KeptRun];
    };
    kept({ ...runs[0], pull: { ...PULL, body: 'As gino and pina asked.' } });
    own = ['gino', 'pina'];
    await open();
    await expect(send(true)).rejects.toThrow('private');
    const both = ['gino', 'pina'].map((text) => ({ kind: 'computer', text }));
    expect(run()?.out?.found).toEqual([{ where: 'text', found: both }]);
    expect(Object.keys(remote.refs)).toEqual(['main']);
    await send(true);
    await until('opened');
  });
});

describe('a change that does not go out', () => {
  it('keeps the work, says why, and goes at the next press', async () => {
    first = (call) => {
      if (call.name === 'create commit') throw new GhFailure('signed out');
      return undefined;
    };
    await send();
    expect(await held()).toEqual({ why: 'github', failure: { kind: 'signed out' } });
    expect(sent()).toEqual(['branch green', 'commit red', 'pull waiting']);
    expect(run()?.out?.branch).toBe(BRANCH);
    await opened.close();
    await open();
    expect(await held()).toEqual({ why: 'github', failure: { kind: 'signed out' } });
    first = () => undefined;
    await send();
    await until('opened');
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
  });

  it('keeps its branch when the person calls them another way meanwhile', async () => {
    first = (call) => {
      if (call.name === 'create commit') throw new GhFailure('signed out');
      return undefined;
    };
    await send();
    await held();
    first = () => undefined;
    opened.has({ profile: { choices: { base: 'main', names: 'conventional' } } });
    await send();
    await until('opened');
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
  });

  it('says that it was taken off, when that was why', async () => {
    first = (call) => {
      if (call.name === 'create commit') opened.now.repositories = [];
      return undefined;
    };
    await send();
    expect(await held()).toEqual({ why: 'not listed' });
    expect(remote.pulls).toEqual([]);
  });

  it('stops before the next act when what the work rests on is another thing', async () => {
    first = (call) => {
      if (call.name === 'create commit') {
        opened.has({ profile: { choices: { base: 'dev', names: 'free' } } });
      }
      return undefined;
    };
    await send();
    expect(await held()).toEqual({ why: 'other now', than: 'base' });
    expect(remote.pulls).toEqual([]);
    await expect(send()).rejects.toThrow('moved on');
  });

  it.each<[string, MadeUpIssue, boolean]>([
    ['another text', { body: 'Made-up before' }, false],
    ['another title', { title: 'Made-up before' }, false],
    ['the same text with other ends of its lines', { body: 'Made-up\r\ntext' }, true],
  ])('is written only when its issue has the text that was read: %s', async (_, now, goes) => {
    await opened.close();
    kept({ ...READY, body: goes ? 'Made-up\ntext' : READY.body });
    await open();
    first = ({ name }) => {
      if (name !== 'issue') return undefined;
      const body: unknown = Object.values(issueReply(7, 12, now))[0]?.body;
      return { status: 200, headers: new Map(), body };
    };
    await send();
    if (goes) {
      await until('opened');
      return;
    }
    expect(await held()).toEqual({ why: 'other now', than: 'text' });
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });

  it('tells the files that GitHub has otherwise', async () => {
    remote = remoteWith({ id: 7, files: { ...BEFORE, 'src/a.ts': '$Id$' } });
    await send();
    expect(await held()).toEqual({ why: 'cannot send', of: 'rewritten', files: ['src/a.ts'] });
    await expect(send()).rejects.toThrow('moved on');
  });

  it('does not go when what the container gives is another thing', async () => {
    made.box.issues.outgoing.mockResolvedValue({ ...told, objects: {} });
    await send();
    expect(await held()).toEqual({ why: 'unexpected' });
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });

  it('goes with the account that the person saw, and with no other', async () => {
    remote.account = 'somebody-else';
    await send();
    expect(await held()).toEqual({ why: 'other account', account: 'somebody-else' });
    expect(Object.keys(remote.refs)).toEqual(['main']);
    opened.has({ open: { ...READ, account: 'somebody-else' } });
    expect(run()?.out?.account).toBe('somebody-else');
    await opened.runs.send({ run: RUN, notPrivate: false, account: 'somebody-else' });
    await until('opened');
  });

  it('tries a branch with no folder when GitHub refuses the other, and shows it first', async () => {
    await opened.close();
    remote.refs.docs = 'a'.repeat(40);
    kept({ ...READY, names: 'conventional', pull: { ...PULL, title: 'docs: round the total' } });
    await open();
    await send();
    expect(await held()).toMatchObject({ why: 'not taken', of: 'branch' });
    expect(run()?.out?.branch).toBe('docs-12-round-the-total-3f9a1c2b');
    expect(Object.keys(remote.refs)).toEqual(['main', 'docs']);
    await opened.close();
    await open();
    await send();
    await until('opened');
    expect(remote.pulls[0]?.head).toBe('docs-12-round-the-total-3f9a1c2b');
  });

  it('says nothing of a request that had left before this press', async () => {
    opened.sendings.unanswered.set(RUN, { kind: 'no network' });
    await send();
    expect(run()?.now).toEqual({ is: 'sending' });
    await until('opened');
  });

  it('has its three steps also in a program that is started again half way', async () => {
    first = ({ name }) => {
      // That one is asked again for as long as it takes: three that have no answer are a no.
      if (name === 'create commit') throw new GhFailure('no network');
      return undefined;
    };
    await send();
    await waitFor(() => {
      expect(sent()).toEqual(['branch green', 'commit running', 'pull waiting']);
    });
    await opened.close();
    await open();
    expect(
      run()
        ?.steps.slice(-3)
        .map(({ what }) => what),
    ).toEqual(['branch', 'commit', 'pull']);
    first = () => undefined;
    await until('opened');
  });

  it('can be stopped while GitHub does not answer, and goes on from there', async () => {
    let isLost = true;
    first = ({ name }) => {
      if (isLost && name === 'create branch') throw new GhFailure('no network');
      return undefined;
    };
    await send();
    await until('sending');
    await opened.runs.stop({ run: RUN });
    isLost = false;
    await waitFor(() => {
      expect(run()?.now).toEqual({ is: 'stopped' });
    });
    expect(Object.keys(remote.refs)).toEqual(['main']);
    await again();
    await send();
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
  });
});

/** As the person does with one that was stopped. */
async function marked(): Promise<void> {
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
  await opened.sessions.look();
}
async function again(): Promise<void> {
  await marked();
  await opened.runs.begin({ ...ISSUE, from: 'there' });
  await until('ready');
}

/** Another work that has the turn, until it is let go. */
async function otherInTurn(): Promise<() => Promise<unknown>> {
  const answer = Promise.withResolvers<never>();
  vi.spyOn(opened.next, 'toStart').mockReturnValue(answer.promise);
  await opened.sessions.look();
  const other = opened.runs.begin({ repository: 7, number: 99 }).catch(() => undefined);
  await waitFor(() => {
    expect(opened.next.toStart).toHaveBeenCalled();
  });
  return () => {
    answer.reject(new Error('made up'));
    return other;
  };
}

describe('a stop that waits for its turn', () => {
  it('leaves nothing of a yes that came before it', async () => {
    const letGo = await otherInTurn();
    const sending = expect(send()).rejects.toThrow('moved on');
    await waitFor(() => {
      expect(made.box.issues.outgoing).toHaveBeenCalled();
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    first = () => {
      throw new GhFailure('no answer');
    };
    const stopping = opened.runs.stop({ run: RUN });
    await Promise.all([letGo(), sending, stopping]);
    expect(run()?.now).toEqual({ is: 'stopped' });
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).not.toContain('"yes"');
    await opened.runs.throwAway({ run: RUN });
    expect(run()).toBeUndefined();
  });

  it('ends the press before it, also when the work goes on from there meanwhile', async () => {
    const answers = Promise.withResolvers<typeof told>();
    made.box.issues.outgoing.mockReturnValueOnce(answers.promise);
    const sending = expect(send()).rejects.toThrow('moved on');
    await opened.runs.stop({ run: RUN });
    await again();
    answers.resolve(told);
    await sending;
    expect(run()?.now).toEqual({ is: 'ready' });
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).not.toContain('"yes"');
  });

  it('ends the press before it, and not the one after', async () => {
    const answers = Promise.withResolvers<typeof told>();
    made.box.issues.outgoing.mockReturnValueOnce(answers.promise);
    const sending = expect(send()).rejects.toThrow('moved on');
    await opened.runs.stop({ run: RUN });
    await again();
    await send();
    answers.resolve(told);
    await sending;
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
  });

  it('holds from the press: no act begins after it', async () => {
    let isLost = true;
    first = ({ name }) => {
      if (isLost && name === 'create branch') throw new GhFailure('no network');
      return undefined;
    };
    await send();
    const letGo = await otherInTurn();
    const stopping = opened.runs.stop({ run: RUN });
    expect(run()?.now).toEqual({ is: 'stopping' });
    isLost = false;
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(Object.keys(remote.refs)).toEqual(['main']);
    await Promise.all([letGo(), stopping]);
    await waitFor(() => {
      expect(run()?.now).toEqual({ is: 'stopped' });
    });
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });

  it('holds also when the disk refuses it: then it is a pause', async () => {
    let isLost = true;
    first = ({ name }) => {
      if (isLost && name === 'create branch') throw new GhFailure('no network');
      return undefined;
    };
    await send();
    opened.refuses.write = true;
    await expect(opened.runs.stop({ run: RUN })).rejects.toThrow('not saved');
    isLost = false;
    expect(await held()).toEqual({ why: 'paused' });
    expect(Object.keys(remote.refs)).toEqual(['main']);
    opened.refuses.write = false;
    await send();
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
  });
});

describe('a stop while a request is on its way', () => {
  /** The press of a stop after GitHub did this, and before it has answered. */
  async function stopAt(name: string): Promise<() => void> {
    const answers = Promise.withResolvers<undefined>();
    const isDone = Promise.withResolvers<undefined>();
    late = async (call) => {
      if (call.name !== name) return;
      isDone.resolve(undefined);
      await answers.promise;
    };
    await send();
    await isDone.promise;
    await opened.runs.stop({ run: RUN });
    expect(run()?.now).toEqual({ is: 'stopped', onGitHub: 'asked' });
    return () => {
      answers.resolve(undefined);
    };
  }

  it('says that its pull request was opened, and no second one can be made', async () => {
    const answer = await stopAt('open pull');
    await marked();
    await expect(opened.runs.begin({ ...ISSUE, from: 'zero' })).rejects.toThrow('moved on');
    answer();
    expect((await until('opened')).number).toBe(300);
    await expect(opened.runs.begin({ ...ISSUE, from: 'zero' })).rejects.toThrow('moved on');
    expect(remote.pulls).toHaveLength(1);
  });

  it.each([
    ['create branch', 'branch'],
    ['create commit', 'commit'],
  ] as const)('says what is there of it: %s', async (name, onGitHub) => {
    const answer = await stopAt(name);
    answer();
    await waitFor(() => {
      expect(run()?.now).toEqual({ is: 'stopped', onGitHub });
    });
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
    expect(remote.pulls).toEqual([]);
    await again();
    await send();
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
  });

  it('does not say that one had left while GitHub was only being read', async () => {
    const answers = Promise.withResolvers<undefined>();
    const isRead = Promise.withResolvers<undefined>();
    let times = 0;
    late = async ({ name }) => {
      if (name !== 'compare') return;
      times += 1;
      // The first is of the press itself, before anything is to be sent.
      if (times === 1) return;
      isRead.resolve(undefined);
      await answers.promise;
    };
    await send();
    await isRead.promise;
    await opened.runs.stop({ run: RUN });
    expect(run()?.now).toEqual({ is: 'stopping' });
    answers.resolve(undefined);
    await waitFor(() => {
      expect(run()?.now).toEqual({ is: 'stopped' });
    });
    expect(Object.keys(remote.refs)).toEqual(['main']);
  });

  it('asks GitHub what it did when its journal is lost, until it answers', async () => {
    await stopAt('open pull');
    await opened.close();
    rmSync(join(dataDir, 'journal.jsonl'));
    late = () => Promise.resolve();
    first = ({ name }) => {
      if (name === 'sent') throw new GhFailure('no network');
      return undefined;
    };
    await open();
    await marked();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(run()?.now).toEqual({ is: 'stopped', onGitHub: 'asked' });
    await expect(opened.runs.begin({ ...ISSUE, from: 'zero' })).rejects.toThrow('moved on');
    first = () => undefined;
    expect((await until('opened')).number).toBe(300);
  });

  it('can be thrown away also when GitHub never says what it did', async () => {
    const answer = await stopAt('open pull');
    await opened.runs.throwAway({ run: RUN });
    answer();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(run()).toBeUndefined();
  });

  it('is followed to its end by a program that is started again', async () => {
    await stopAt('open pull');
    await opened.close();
    late = () => Promise.resolve();
    await open();
    expect((await until('opened')).number).toBe(300);
  });
});

describe('a change that went out in part', () => {
  it('does not speak of a branch that somebody deleted', async () => {
    first = ({ name }) => {
      if (name === 'open pull') throw new GhFailure('limit');
      return undefined;
    };
    await send();
    await held();
    Reflect.deleteProperty(remote.refs, BRANCH);
    remote.issue = { number: 12, title: READY.title, body: READY.body, state: 'CLOSED' };
    await send();
    await waitFor(() => {
      expect(run()?.now).toEqual({ is: 'held', trouble: { why: 'issue closed' } });
    });
    await opened.runs.stop({ run: RUN });
    expect(run()?.now).toEqual({ is: 'stopped' });
  });

  it('says why it has stopped only once its last request has its end', async () => {
    const isDone = Promise.withResolvers<undefined>();
    late = async ({ name }) => {
      if (name !== 'create commit') return;
      isDone.resolve(undefined);
      await new Promise(() => undefined);
    };
    await send();
    await isDone.promise;
    await opened.close();
    late = () => Promise.resolve();
    first = ({ name }) => {
      if (name === 'sent') throw new GhFailure('no network');
      return undefined;
    };
    await open({ changes: [{ made: 'up' }] });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(run()?.now.is).toBe('sending');
    first = () => undefined;
    expect(await held()).toEqual({ why: 'to confirm' });
    await opened.runs.stop({ run: RUN });
    expect(run()?.now).toEqual({ is: 'stopped', onGitHub: 'commit' });
    expect(remote.pulls).toEqual([]);
  });
});

describe('a pull request that is there', () => {
  it('has its card here until GitHub gives it, and then nothing of it stays', async () => {
    await send();
    await until('opened');
    await expect(opened.runs.stop({ run: RUN })).rejects.toThrow('moved on');
    await expect(opened.runs.throwAway({ run: RUN })).rejects.toThrow('moved on');
    reads(Date.now(), 299);
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(run()?.now.is).toBe('opened');
    expect(made.box.issues.takeAway).not.toHaveBeenCalled();
    reads(Date.now(), 300, 299);
    await waitFor(() => {
      expect(run()).toBeUndefined();
      expect(made.box.issues.takeAway).toHaveBeenCalledWith(RUN);
    });
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).not.toContain('Round the total');
  });

  it('leaves also when it was merged before it was ever read', async () => {
    await send();
    await until('opened');
    reads(Date.now() + 200_000);
    await waitFor(() => {
      expect(run()).toBeUndefined();
    });
  });

  it('leaves as soon as it is among those that were merged', async () => {
    await send();
    await until('opened');
    const open = { ...READ, readAt: Date.now() };
    opened.has({ open, merged: [{ number: 300 }] });
    await waitFor(() => {
      expect(run()).toBeUndefined();
    });
  });

  it('is followed again by a program that starts', async () => {
    await send();
    await until('opened');
    await opened.close();
    await open();
    expect(run()?.now.is).toBe('opened');
    reads(Date.now(), 300);
    await waitFor(() => {
      expect(run()).toBeUndefined();
    });
  });

  it('is there once also when the program was closed half way, and its journal is lost', async () => {
    first = ({ name }) => {
      if (name === 'open pull') throw new GhFailure('no network');
      return undefined;
    };
    await send();
    await waitFor(() => {
      expect(sent()).toContain('commit green');
    });
    await opened.close();
    rmSync(join(dataDir, 'journal.jsonl'));
    first = () => undefined;
    await open();
    await until('opened');
    expect(remote.pulls).toHaveLength(1);
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
  });
});
