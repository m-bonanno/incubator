import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SEND_STEPS, type RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import { toldOf, type Files } from './fixtures/made-up-objects.cjs';
import { answerOf, remoteWith, type Remote } from './fixtures/made-up-remote.cjs';
import { pretendBox } from './fixtures/pretend-box.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { GhFailure, type Answer } from './gh.ts';
import { ACTS, fingerprint, SEND_CHANGE, weigh, type Ready, type ToSend } from './sending.ts';
import { createWork, type Work } from './work.ts';

const RUN = '3f9a1c2b-0000-4000-8000-000000000001';
const BASE = 'a'.repeat(40);
const ISSUE = { title: 'Made-up issue', body: 'Made-up text' };
const BRANCH = 'fix/12-round-the-total-3f9a1c2b';
const BEFORE: Files = { 'src/a.ts': 'one\n', 'src/b.ts': 'two\n', 'README.md': 'Made up\n' };
const AFTER: Files = { 'src/a.ts': '1\n', 'src/c.ts': 'three\n', 'README.md': 'Made up\n' };
const CHANGED = [{ path: 'src/a.ts' }, { path: 'src/b.ts' }, { path: 'src/c.ts' }];

const readyWith = (after: Files, more: Partial<Ready> = {}): Ready => ({
  ...{ id: RUN, number: 12, name: 'acme/made-up-shop', base: 'main', commit: BASE },
  ...{ tree: toldOf(BEFORE, after).tree, copied: toldOf(BEFORE, after).told.base, files: CHANGED },
  ...{ title: 'fix: round the total', body: 'Made-up words.\n\nCloses #12\n', ...more },
});
const boxWith = (after: Files) => {
  const made = pretendBox();
  made.box.issues.outgoing.mockResolvedValue(toldOf(BEFORE, after).told);
  return made.box;
};

let remote: Remote;
/** What happens to a call before or after GitHub has done it. */
let on: (call: Call, when: 'before' | 'after') => Answer | undefined;
const asked: string[] = [];
const ask = (call: Call): Promise<Answer> => {
  asked.push(call.name);
  const early = on(call, 'before');
  const reply = early ?? answerOf(remote, call.args, call.input);
  const late = early ?? on(call, 'after');
  if (!reply) throw new Error(`Not made up: ${call.name}`);
  return Promise.resolve(
    late ?? answer(structuredClone('body' in reply ? reply.body : {}) as object, reply.status),
  );
};
const gh = { ask, fetch: vi.fn(), close: vi.fn() };
const answer = (body: object, status = 200): Answer => ({ status, headers: new Map(), body });

beforeEach(() => {
  remote = remoteWith({ id: 7, files: BEFORE, issue: { number: 12, ...ISSUE } });
  on = () => undefined;
  asked.length = 0;
});

describe('a change that is ready', () => {
  const look = (
    after: Files,
    {
      own = [],
      branch = BRANCH,
      ...more
    }: Partial<Ready> & { readonly own?: readonly string[]; readonly branch?: string } = {},
  ) =>
    weigh({ box: boxWith(after).issues, gh, own }, readyWith(after, more), {
      ...{ repository: 7, branch },
    });

  it('has each file by its fingerprint', async () => {
    const files = remoteWith({ id: 1, files: AFTER }).commits[BASE]?.files;
    expect(await look(AFTER)).toEqual({
      branch: BRANCH,
      files: [
        { path: 'src/a.ts', blob: files?.['src/a.ts']?.sha },
        { path: 'src/b.ts' },
        { path: 'src/c.ts', blob: files?.['src/c.ts']?.sha },
      ],
      found: [],
    });
    // It only looks.
    expect(asked).toEqual(['tree']);
  });

  it('is searched for what is private wherever it would be public', async () => {
    const after = {
      ...BEFORE,
      'src/a.ts': 'one\nmail@made-up.org\n',
      'src/+39 333 123 4567.ts': 'x',
      'src/of-gino.ts': 'x',
    };
    const found = await look(after, {
      files: [
        { path: 'src/+39 333 123 4567.ts' },
        { path: 'src/a.ts' },
        { path: 'src/of-gino.ts' },
      ],
      title: 'fix: what gino asked',
      body: 'C:\\Users\\made-up',
      own: ['gino', 'shop'],
      branch: 'fix/12-what-gino-asked-3f9a1c2b',
    });
    expect(found).toMatchObject({
      found: [
        { where: 'title', found: [{ kind: 'computer', text: 'gino' }] },
        { where: 'text', found: [{ kind: 'path' }] },
        { where: 'branch', found: [{ kind: 'computer', text: 'gino' }] },
        { where: 'file', path: 'src/+39 333 123 4567.ts', found: [{ kind: 'phone' }] },
        { where: 'file', path: 'src/a.ts', found: [{ text: 'mail@made-up.org' }] },
        { where: 'file', path: 'src/of-gino.ts', found: [{ text: 'gino' }] },
      ],
    });
  });

  it('says nothing of what was there already', async () => {
    const before = { ...BEFORE, 'src/a.ts': 'mail@made-up.org\n' };
    const after = { ...before, 'src/a.ts': 'mail@made-up.org\nnew\n' };
    remote = remoteWith({ id: 7, files: before });
    const { box } = pretendBox();
    const { told, tree } = toldOf(before, after);
    box.issues.outgoing.mockResolvedValue(told);
    const ready = readyWith(after, { tree, copied: told.base, files: [{ path: 'src/a.ts' }] });
    const weighed = await weigh({ box: box.issues, gh, own: [] }, ready, {
      ...{ repository: 7, branch: BRANCH },
    });
    expect(weighed).toMatchObject({ found: [] });
  });

  it.each<[string, Files, RunTrouble]>([
    [
      'a file of the rules',
      { ...BEFORE, '.github/a.yml': 'x' },
      { why: 'protected', files: ['.github/a.yml'] },
    ],
    [
      'a program',
      { ...BEFORE, 'src/a.ts': { mode: '100755', text: 'one\n' } },
      { why: 'cannot send', of: 'mode', files: ['src/a.ts'] },
    ],
    [
      'a link',
      { ...BEFORE, 'src/l': { mode: '120000', text: 'a.ts' } },
      { why: 'cannot send', of: 'mode', files: ['src/l'] },
    ],
  ])('stops, and names the file, with %s', async (_, after, trouble) => {
    const files = ('files' in trouble ? trouble.files : []).map((path) => ({ path }));
    expect(await look(after, { files })).toEqual({ trouble });
  });

  it.each<[string, Files]>([
    ['it has written in', { ...BEFORE, 'src/a.ts': '$Format:%H$\n' }],
    ['it has left out', { ...BEFORE, 'src/c.ts': 'there already\n' }],
  ])('stops with a file that the archive of GitHub %s', async (_, files) => {
    remote = remoteWith({ id: 7, files });
    const [file] = Object.keys(files).filter((path) => files[path] !== BEFORE[path]);
    expect(await look(AFTER)).toEqual({
      trouble: { why: 'cannot send', of: 'rewritten', files: [file] },
    });
  });

  it('is not believed when it is not what was checked or shown', async () => {
    await expect(look(AFTER, { tree: 'b'.repeat(40) })).rejects.toThrow('Not what was checked');
    await expect(look(AFTER, { files: [{ path: 'src/a.ts' }] })).rejects.toThrow('shown');
    // The container says that it came from other files than those that were kept at the beginning.
    await expect(look(AFTER, { copied: 'b'.repeat(40) })).rejects.toThrow('Not what came');
  });

  it('is compared folder by folder when GitHub has too many files for one answer', async () => {
    const before: Files = { ...BEFORE, 'src/deep/d.ts': 'four\n' };
    const after: Files = { ...before, 'src/deep/d.ts': '4\n', 'new/e.ts': 'five\n' };
    const { told, tree } = toldOf(before, after);
    const { box } = pretendBox();
    box.issues.outgoing.mockResolvedValue(told);
    const files = [{ path: 'src/deep/d.ts' }, { path: 'new/e.ts' }];
    const ready = readyWith(after, { tree, copied: told.base, files });
    const weighed = (there: Files) => {
      remote = { ...remoteWith({ id: 7, files: there }), isLarge: true };
      return weigh({ box: box.issues, gh, own: [] }, ready, {
        ...{ repository: 7, branch: BRANCH },
      });
    };
    expect(await weighed(before)).toMatchObject({ files: [{ path: 'new/e.ts' }, {}] });
    expect(await weighed({ ...before, 'new/e.ts': 'there already\n' })).toEqual({
      trouble: { why: 'cannot send', of: 'rewritten', files: ['new/e.ts'] },
    });
  });

  it.each([
    [() => new GhFailure('signed out'), 'signed out'],
    [() => answer({ message: 'Not Found' }, 404), 'not found'],
    [() => answer({ tree: [], truncated: true }), 'unexpected'],
  ])('waits for a GitHub that can be asked: %#', async (says, kind) => {
    on = () => {
      const what = says();
      if (what instanceof GhFailure) throw what;
      return what;
    };
    expect(await look(AFTER)).toEqual({ trouble: { why: 'github', failure: { kind } } });
  });
});

describe('a change that the person sends', () => {
  let dataDir: string;
  let work: Work;
  let what: ToSend;
  let isWanted: ToSend['isWanted'];
  const yes = (decision = '00000000-0000-4000-8000-000000000001') =>
    work.acts.decide({
      ...{ entry: 'decision', decision, kind: SEND_CHANGE, text: fingerprint(what) },
      on: { repository: 7, what: 'task', id: RUN },
    });
  const outcomes = (decision = '00000000-0000-4000-8000-000000000001') =>
    work.journal
      .memory()
      .actsFor(decision)
      .map(({ kind, outcome }) => `${kind}: ${outcome}`);
  const ALL = SEND_STEPS.map((step) => `${ACTS[step]}: done`);

  async function open() {
    work = createWork({
      ...{
        dataDir,
        gh,
        box: boxWith(AFTER),
        language: () => 'en',
        quietMs: 20,
        log: () => undefined,
      },
    });
    work.sendings.of = (run) => (run === RUN ? { ...what, isWanted } : undefined);
    await work.journal.start();
  }
  async function close() {
    work.acts.stop();
    await work.journal.stop();
  }
  beforeEach(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-sending-'));
    isWanted = true;
    const ready = readyWith(AFTER);
    const weighed = await weigh({ box: boxWith(AFTER).issues, gh, own: [] }, ready, {
      ...{ repository: 7, branch: BRANCH },
    });
    if ('trouble' in weighed) throw new Error('made up');
    what = {
      ...ready,
      ...weighed,
      issue: ISSUE,
      ...{ account: 'made-up-person', repository: { id: 7, nodeId: 'R_7' }, isWanted: true },
    };
    asked.length = 0;
    await open();
  });
  afterEach(async () => {
    await close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function expectSent(): void {
    expect(Object.keys(remote.refs)).toEqual(['main', BRANCH]);
    expect(remote.refs.main).toBe(BASE);
    expect(Object.keys(remote.commits)).toHaveLength(2);
    const { parents, files, message } = remote.commits[remote.refs[BRANCH] ?? ''] ?? {};
    expect(parents).toEqual([BASE]);
    expect(files).toEqual(remoteWith({ id: 1, files: AFTER }).commits[BASE]?.files);
    expect(message).toEqual({ headline: 'fix: round the total' });
    const { title, body } = what;
    expect(remote.pulls).toEqual([
      { number: 300, title, body, head: BRANCH, base: 'main', state: 'open' },
    ]);
  }

  it('is a branch, one commit and a pull request, each after the one before', async () => {
    yes();
    await waitFor(() => {
      expect(outcomes()).toEqual(ALL);
    });
    expectSent();
    expect(work.journal.memory().actsFor('00000000-0000-4000-8000-000000000001')[2]?.found).toEqual(
      { pull: 300 },
    );
    expect(asked.filter((name) => /create|open/.test(name))).toEqual([
      ...['create branch', 'create commit', 'open pull'],
    ]);
  });

  it.each(['create branch', 'create commit', 'open pull'])(
    'is there once when GitHub did “%s” and its answer was lost',
    async (name) => {
      let lost = 0;
      on = (call, when) => {
        if (call.name !== name || when !== 'after' || lost > 0) return undefined;
        lost += 1;
        throw new GhFailure('no answer');
      };
      yes();
      await waitFor(() => {
        expect(outcomes()).toEqual(ALL);
      });
      expect(lost).toBe(1);
      expectSent();
    },
  );

  it.each(['create branch', 'create commit', 'open pull'])(
    'asks again for “%s” when GitHub had never had it',
    async (name) => {
      let times = 0;
      on = (call, when) => {
        if (call.name !== name || when !== 'before') return undefined;
        times += 1;
        if (times === 1) throw new GhFailure('no answer');
        return undefined;
      };
      yes();
      await waitFor(() => {
        expect(outcomes()).toHaveLength(4);
        expect(outcomes().at(-1)).toBe(ALL[2]);
      });
      expect(times).toBe(2);
      expectSent();
    },
  );

  it('is there once also when the journal was lost', async () => {
    yes();
    await waitFor(() => {
      expect(outcomes()).toEqual(ALL);
    });
    await close();
    rmSync(join(dataDir, 'journal.jsonl'));
    await open();
    yes();
    await waitFor(() => {
      expect(outcomes()).toEqual(ALL);
    });
    expectSent();
  });

  it('has no second pull request when the person has closed the first', async () => {
    yes();
    await waitFor(() => {
      expect(outcomes()).toEqual(ALL);
    });
    remote.pulls.forEach((pull) => (pull.state = 'closed'));
    yes('00000000-0000-4000-8000-000000000002');
    await waitFor(() => {
      expect(outcomes('00000000-0000-4000-8000-000000000002')).toEqual(ALL);
    });
    expect(remote.pulls).toHaveLength(1);
  });

  it.each(['create branch', 'create commit', 'open pull'])(
    'does nothing more once it is not wanted, just before “%s”',
    async (name) => {
      const before = { 'create branch': 1, 'create commit': 2, 'open pull': 3 }[name] ?? 0;
      let looks = 0;
      on = (call, when) => {
        // Each act looks before it, and after it.
        if (call.name === 'sent' && when === 'after') looks += 1;
        if (looks === before * 2 - 1) isWanted = false;
        return undefined;
      };
      yes();
      await waitFor(() => {
        expect(outcomes().at(-1)).toMatch(/failed$/);
      });
      expect(asked).not.toContain(name);
      expect(asked.filter((one) => /create|open/.test(one))).toHaveLength(before - 1);
    },
  );

  it('asks GitHub nothing when its text is another since the yes', async () => {
    const now = what;
    what = { ...what, title: 'fix: made-up before' };
    const decision = '00000000-0000-4000-8000-000000000001';
    const on = { repository: 7, what: 'task', id: RUN } as const;
    work.acts.decide({
      ...{ entry: 'decision', decision, kind: SEND_CHANGE, on, text: fingerprint(now) },
    });
    await waitFor(() => {
      expect(work.journal.memory().isVoid(decision, ACTS.pull)).toBe(true);
    });
    expect(asked).toEqual([]);
  });

  const troubleAfter = async () => {
    yes();
    await waitFor(() => {
      expect(outcomes().at(-1)).toMatch(/failed$/);
    });
    return work.sendings.troubles.get(RUN);
  };

  it.each<[string, () => void]>([
    [
      'a commit of somebody else',
      () => {
        remote.commits['b'.repeat(40)] = { parents: [BASE], files: {} };
        remote.refs[BRANCH] = 'b'.repeat(40);
      },
    ],
    [
      'its files and one more',
      () => {
        const files = remoteWith({ id: 1, files: { ...AFTER, 'x.ts': 'x' } }).commits[BASE]?.files;
        remote.commits['b'.repeat(40)] = { parents: [BASE], files: files ?? {} };
        remote.refs[BRANCH] = 'b'.repeat(40);
      },
    ],
    [
      'a commit after its own',
      () => {
        remote.commits['b'.repeat(40)] = { parents: [BASE], files: {} };
        remote.commits['c'.repeat(40)] = { parents: ['b'.repeat(40)], files: {} };
        remote.refs[BRANCH] = 'c'.repeat(40);
      },
    ],
  ])('writes over nothing when its branch has %s', async (_, others) => {
    others();
    const before = structuredClone(remote);
    expect(await troubleAfter()).toEqual({ why: 'not ours' });
    expect(remote).toEqual(before);
  });

  it.each<[string, () => void, RunTrouble]>([
    [
      'its base was written again without the commit it began from',
      () => {
        remote.commits['c'.repeat(40)] = { parents: [], files: {} };
        remote.refs.main = 'c'.repeat(40);
      },
      { why: 'other now', than: 'history' },
    ],
    [
      'its base went back to before that commit',
      () => {
        remote.commits[BASE] = { parents: ['c'.repeat(40)], files: {} };
        remote.commits['c'.repeat(40)] = { parents: [], files: {} };
        remote.refs.main = 'c'.repeat(40);
      },
      { why: 'other now', than: 'history' },
    ],
    [
      'its base is not there any more',
      () => {
        delete remote.refs.main;
      },
      { why: 'other now', than: 'base gone' },
    ],
    [
      'its issue was closed',
      () => {
        remote.issue = { number: 12, ...ISSUE, state: 'CLOSED' };
      },
      { why: 'issue closed' },
    ],
    [
      'its issue was closed with another text',
      () => {
        remote.issue = { number: 12, title: 'Other', body: 'Other', state: 'CLOSED' };
      },
      { why: 'issue closed' },
    ],
    [
      'another account is signed in',
      () => {
        remote.account = 'somebody-else';
      },
      { why: 'other account', account: 'somebody-else' },
    ],
  ])('lets nothing leave when %s', async (_, others, trouble) => {
    others();
    const before = structuredClone(remote);
    expect(await troubleAfter()).toEqual(trouble);
    expect(remote).toEqual(before);
  });

  it('goes when its base has only moved on', async () => {
    remote.commits['c'.repeat(40)] = { parents: [BASE], files: {} };
    remote.refs.main = 'c'.repeat(40);
    yes();
    await waitFor(() => {
      expect(outcomes()).toEqual(ALL);
    });
  });

  it('looks again also when its branch is there already', async () => {
    remote.refs[BRANCH] = BASE;
    remote.issue = { number: 12, ...ISSUE, state: 'CLOSED' };
    expect(await troubleAfter()).toEqual({ why: 'issue closed' });
    expect(asked).not.toContain('create commit');
  });

  it.each([
    ['create commit', 'was taken away'],
    ['open pull', 'went back'],
  ])('can go on before “%s” when its branch %s', async (name) => {
    let isDone = false;
    on = (call, when) => {
      const before = name === 'create commit' ? 'create branch' : 'create commit';
      if (call.name === 'sent' && when === 'before' && isDone) {
        if (name === 'create commit') Reflect.deleteProperty(remote.refs, BRANCH);
        else remote.refs[BRANCH] = BASE;
        isDone = false;
      }
      // The look that says that it was done is the next one.
      if (call.name === 'sent' && when === 'after' && asked.at(-2) === before) isDone = true;
      return undefined;
    };
    expect(await troubleAfter()).toEqual({ why: 'branch gone' });
    on = () => undefined;
    yes('00000000-0000-4000-8000-000000000002');
    await waitFor(() => {
      expect(outcomes('00000000-0000-4000-8000-000000000002')).toEqual(ALL);
    });
    expectSent();
  });

  it('leaves open what it was looking at when the program closes, and goes on after', async () => {
    const cut = Promise.withResolvers<undefined>();
    const isAt = Promise.withResolvers<undefined>();
    const { ask: real } = gh;
    let looks = 0;
    gh.ask = async (call) => {
      if (call.name === 'sent' && ++looks === 3) {
        isAt.resolve(undefined);
        await cut.promise;
        throw new GhFailure('unexpected');
      }
      return real(call);
    };
    yes();
    await isAt.promise;
    // As the engine does: first it says so, and then it ends what `gh` is at.
    work.sendings.isClosing = true;
    work.acts.stop();
    cut.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await work.journal.stop();
    gh.ask = real;
    await open();
    await waitFor(() => {
      expect(outcomes()).toEqual([ALL[0], 'create commit: interrupted', ALL[1], ALL[2]]);
    });
    expectSent();
  });

  it('stops when somebody writes in its branch half way', async () => {
    on = (call, when) => {
      if (call.name === 'create commit' && when === 'before') {
        remote.commits['b'.repeat(40)] = { parents: [BASE], files: {} };
        remote.refs[BRANCH] = 'b'.repeat(40);
      }
      return undefined;
    };
    expect(await troubleAfter()).toMatchObject({ why: 'not taken', of: 'commit' });
    expect(remote.refs[BRANCH]).toBe('b'.repeat(40));
    expect(remote.pulls).toEqual([]);
  });

  it.each<[string, string, Answer, RunTrouble]>([
    [
      'create branch',
      'a rule',
      answer({ message: 'Repository rule violations found' }, 422),
      { why: 'not taken', of: 'branch', said: 'Repository rule violations found' },
    ],
    [
      'create commit',
      'a refusal with the status of a yes',
      answer({
        data: { createCommitOnBranch: null },
        errors: [{ type: 'FORBIDDEN', message: 'Made-up rule' }],
      }),
      { why: 'not taken', of: 'commit', said: 'Made-up rule' },
    ],
    [
      'open pull',
      'two words of its own',
      answer({ message: 'Validation Failed', errors: [{ message: 'Made up' }] }, 422),
      { why: 'not taken', of: 'pull', said: 'Validation Failed Made up' },
    ],
  ])('says why GitHub did not take “%s”: %s', async (name, _, says, trouble) => {
    on = (call, when) => (call.name === name && when === 'before' ? says : undefined);
    expect(await troubleAfter()).toEqual(trouble);
    expect(asked.filter((one) => one === name)).toHaveLength(1);
  });

  it('does not ask for ever a GitHub that says neither yes nor no', async () => {
    const says = answer({ data: null, errors: [{ message: 'Something went wrong' }] });
    on = (call, when) => (call.name === 'create commit' && when === 'before' ? says : undefined);
    const trouble = { why: 'not taken', of: 'commit', said: 'Something went wrong' };
    expect(await troubleAfter()).toEqual(trouble);
    expect(asked.filter((one) => one === 'create commit')).toHaveLength(3);
  });

  it.each(['unexpected', 'no answer'] as const)(
    'does not ask for ever a GitHub that is at fault: %s',
    async (kind) => {
      on = (call, when) => {
        if (call.name === 'create commit' && when === 'before') throw new GhFailure(kind);
        return undefined;
      };
      expect(await troubleAfter()).toEqual({ why: 'github', failure: { kind } });
      expect(asked.filter((one) => one === 'create commit')).toHaveLength(3);
    },
  );

  it('does not count the times that there was no network', async () => {
    let times = 0;
    on = (call, when) => {
      if (call.name !== 'create commit' || when !== 'before') return undefined;
      times += 1;
      if (times <= 4) throw new GhFailure('no network');
      return undefined;
    };
    yes();
    await waitFor(() => {
      expect(outcomes().at(-1)).toBe(ALL[2]);
    });
    expect(times).toBe(5);
    expectSent();
  });

  it.each(['signed out', 'limit', 'no network'] as const)(
    'stops with the work kept when GitHub cannot be asked: %s',
    async (kind) => {
      on = () => {
        throw new GhFailure(kind);
      };
      expect(await troubleAfter()).toEqual({ why: 'github', failure: { kind } });
      expect(Object.keys(remote.refs)).toEqual(['main']);
      on = () => undefined;
      yes('00000000-0000-4000-8000-000000000002');
      await waitFor(() => {
        expect(outcomes('00000000-0000-4000-8000-000000000002')).toEqual(ALL);
      });
      expectSent();
    },
  );

  it('stops when the signed-in account is lost at the very request', async () => {
    on = (call, when) => {
      if (call.name === 'create commit' && when === 'before') throw new GhFailure('refused');
      return undefined;
    };
    expect(await troubleAfter()).toEqual({ why: 'github', failure: { kind: 'refused' } });
  });
});
