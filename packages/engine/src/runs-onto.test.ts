import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunNow, RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import { filesOf, toldOf } from './fixtures/made-up-objects.cjs';
import { answerOf, type Remote } from './fixtures/made-up-remote.cjs';
import {
  change,
  changed,
  found,
  KEPT,
  openRuns,
  pretendWork,
  reviewed,
  SHOP,
  type Now,
} from './fixtures/made-up-run.ts';
import { BEGAN, BRANCH, FILES, HEAD, NOW, remoteInConflict } from './fixtures/made-up-update.ts';
import { openedByUs, PULL } from './fixtures/opened-by-us.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import type { Answer } from './gh.ts';
import type { KeptRun, KeptRuns } from './run-file.ts';

const OURS = toldOf(FILES.began, FILES.head);
const BOTH = toldOf(FILES.now, FILES.both);
/** What the files came as: those from which the branch began, and then those of the base now. */
const CAME = OURS.told.base;
const THEN = BOTH.told.base;
/** What is different on the base as it is now, once the two are together. */
const DONE = {
  tree: BOTH.tree,
  files: [
    changed('a.ts'),
    changed('c.ts', { is: 'deleted', added: 0 }),
    changed('d.ts', { is: 'new', removed: 0 }),
  ],
};
const MARKS = { lines: '@@ -1 +1,3 @@\n+<<<<<<< 1\n+>>>>>>> 3', marked: true } as const;
const MARKED = change(8, changed('a.ts', MARKS));
const ACCOUNT = 'made-up-person';

let dataDir: string;
let remote: Remote;
let made: ReturnType<typeof pretendBox>;
let claude: ReturnType<typeof pretendWork>;
let opened: Awaited<ReturnType<typeof openRuns>>;
/** What happens to a call before GitHub has it. */
let first: (call: Call) => void;

/** The list of what is open, as it was read last. */
const listed = (readAt = 1, more: object = {}) => {
  const one = { number: PULL, conflict: 'yes', base: 'main', commit: HEAD, ...more };
  return { open: { readAt, account: ACCOUNT, pulls: { total: 1, list: [one] } } };
};

async function open(): Promise<void> {
  const gh = pretendGh(SHOP);
  const ask = async (call: Call): Promise<Answer> => {
    first(call);
    if (call.name === 'branch') {
      const body = { commit: { sha: remote.refs.main } };
      return { status: 200, headers: new Map(), body };
    }
    const reply = answerOf(remote, call.args, call.input);
    if (!reply) return gh.ask(call);
    const { status = 200, body } = structuredClone(reply) as { status?: number; body: unknown };
    return { status, headers: new Map(), body };
  };
  opened = await openRuns({ dataDir, made, gh: { ...gh, ask }, has: listed() });
  await opened.sessions.look();
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-onto-'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  remote = remoteInConflict();
  first = () => undefined;
  made = pretendBox();
  claude = pretendWork(made);
  const { issues } = made.box;
  // By what was copied last.
  const keeps = [OURS.tree, CAME, THEN];
  issues.keep.mockImplementation(() => Promise.resolve(keeps.shift() ?? THEN));
  issues.outgoing.mockImplementation((_, tree) =>
    Promise.resolve(tree === OURS.tree ? OURS.told : BOTH.told),
  );
  issues.bring.mockResolvedValue({ ...MARKED, conflicts: ['a.ts'] });
  await open();
  for (const said of openedByUs()) opened.journal.write(said);
});
afterEach(async () => {
  await opened.close();
  await waitFor(() => {
    expect(opened.runs.isAtWork()).toBe(false);
  });
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
});

const pull = { repository: 7, number: PULL };
const run = () => opened.runs.state().runs[0];
const id = () => run()?.id ?? '';
const solve = (account = ACCOUNT) => opened.runs.solve({ ...pull, account });
const again = () => opened.runs.again({ run: id() });
const send = () => opened.runs.send({ run: id(), notPrivate: false, account: ACCOUNT });
const steps = () =>
  run()?.steps.map(({ what, name, is }) => [what, name, is].filter(Boolean).join(' '));
const until = <Is extends RunNow['is']>(is: Is): Promise<Now<Is>> =>
  waitFor(() => {
    const now = run()?.now;
    expect(now?.is).toBe(is);
    return now as Now<Is>;
  });
const held = async (why: RunTrouble['why']) => {
  const { trouble } = await until('held');
  expect(trouble.why).toBe(why);
  return trouble;
};
const kept = () => JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as KeptRuns;
const solves = () => claude.gives({ does: DONE, says: [KEPT] });
/** Of the commit that is the last in the branch. */
const last = () => remote.commits[remote.refs[BRANCH] ?? ''];
const theirs = () => {
  const files = filesOf({ ...FILES.head, 'theirs.ts': 'x' });
  remote.commits['d'.repeat(40)] = { parents: [HEAD], files };
  remote.refs[BRANCH] = 'd'.repeat(40);
};

describe('a pull request in conflict', () => {
  it('can be given to Claude when this program has opened it, and until it is', async () => {
    expect(opened.runs.state().toSolve).toEqual([pull]);
    for (const more of [{ number: 301 }, { conflict: 'no' }, { base: 'other' }]) {
      opened.has(listed(1, more));
      expect(opened.runs.state().toSolve).toEqual([]);
    }
    opened.has(listed());
    solves();
    await solve();
    expect(opened.runs.state().toSolve).toEqual([]);
    await until('opened');
  });

  it('says which files had no marks, and whether each is still there', async () => {
    made.box.issues.bring.mockResolvedValue({
      ...change(8, changed('a.ts', MARKS), changed('d.ts', { is: 'new', removed: 0 }), {
        // Too long: of its lines come only the number, and that they have marks.
        ...{ path: 'long.ts', is: 'changed', added: 9, removed: 1, marked: true },
      }),
      conflicts: ['a.ts', 'c.ts', 'd.ts', 'e.ts', 'long.ts'],
    });
    solves();
    await solve();
    await until('opened');
    const plan = JSON.stringify(made.box.fill.mock.calls.at(0)?.[1]);
    expect(plan).toContain('No mark is in `c.ts`, `e.ts`: you find there what the repository has');
    expect(plan).toContain('No mark is in `d.ts`: you find there what this change');
    expect(run()?.solved).toEqual([
      {
        files: ['a.ts', 'c.ts', 'd.ts', 'e.ts', 'long.ts'],
        words: 'Made up: both are kept',
        apart: [
          { path: 'c.ts', stays: false },
          { path: 'd.ts', stays: true },
          { path: 'e.ts', stays: true },
        ],
      },
    ]);
  });

  it('is updated after one press, and after two, with what Claude has made of the two', async () => {
    solves();
    await Promise.all([solve(), solve()]);
    await until('opened');
    await solve();
    expect(opened.runs.state().runs).toHaveLength(1);
    expect(steps()).toEqual([
      ...['copy green', 'base green', 'before lint green', 'before test green', 'solve green'],
      ...['after lint green', 'after test green', 'review green', 'fails again green'],
      ...['last lint green', 'last test green', 'update green'],
    ]);
    expect(last()).toMatchObject({ parents: [HEAD, NOW], files: filesOf(FILES.both) });
    expect(remote.pulls).toMatchObject([{ title: 'fix: made up', state: 'open' }]);
    // From where the two have gone apart, and not from where the base is.
    expect(made.box.issues.bring.mock.calls).toEqual([[id(), CAME, OURS.tree]]);
    expect(claude.others.text.heard).toEqual([]);
    expect(run()).toMatchObject({
      ...{ ofPull: true, number: PULL, title: 'fix: made up' },
      solved: [{ files: ['a.ts'], words: 'Made up: both are kept' }],
      now: { is: 'opened', number: PULL },
    });
  });

  it('is updated also when it is more than a small issue, as the person had sent it', async () => {
    const [one, ...others] = DONE.files;
    claude.gives({
      does: { ...DONE, files: [{ ...one, added: 900 }, ...others] as never },
      says: [KEPT],
    });
    await solve();
    await until('opened');
    expect(claude.heard).toHaveLength(1);
  });

  it('asks no Claude when nothing is in conflict, and runs all the checks', async () => {
    made.box.issues.bring.mockResolvedValue({ ...DONE, conflicts: [] });
    await solve();
    await until('opened');
    expect([...claude.heard, ...claude.others.review.heard]).toEqual([]);
    expect(steps()).toEqual([
      ...['copy green', 'base green', 'before lint green', 'before test green', 'solve not run'],
      ...['after lint not run', 'after test not run', 'review not run', 'fails again green'],
      ...['last lint green', 'last test green', 'update green'],
    ]);
    expect(last()?.files).toEqual(filesOf(FILES.both));
    expect(opened.runs.updatedOf(pull)).toMatchObject({ solved: [], left: [] });
  });

  it('says what became of it after it was read, as long as it is open', async () => {
    const left = found({ is: 'left', what: 'Made-up thing that is left' });
    solves();
    claude.reviews({ says: [reviewed(found(), left)] });
    expect(opened.runs.updatedOf(pull)).toBeUndefined();
    await solve();
    await until('opened');
    expect(run()?.solved).toEqual([
      { files: ['a.ts'], words: 'Made up: both are kept', fixed: ['Made-up fault'] },
    ]);
    const updated = {
      at: expect.any(Number) as number,
      // The words are from before the second reading.
      solved: [{ files: ['a.ts'], words: 'Made up: both are kept', fixed: ['Made-up fault'] }],
      left: ['Made-up thing that is left'],
    };
    expect(opened.runs.updatedOf(pull)).toEqual(updated);
    // The list that was read before still has the commit of before.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(run()?.now.is).toBe('opened');
    opened.has(listed(Date.now() + 1, { commit: remote.refs[BRANCH], conflict: 'no' }));
    await waitFor(() => {
      expect(run()).toBeUndefined();
    });
    expect(opened.runs.updatedOf(pull)).toEqual(updated);
    await opened.close();
    await open();
    expect(opened.runs.updatedOf(pull)).toEqual(updated);
    expect(opened.next.state()).toMatchObject({ next: [] });
  });

  it('says too what came of it the time before, which the person may not have read', async () => {
    const before = { files: ['x.ts'], words: 'Made up: the first time', fixed: ['Put right'] };
    const updated = [{ ...pull, at: 1, solved: [before], left: ['Left the first time'] }];
    await opened.close();
    writeFileSync(
      join(dataDir, 'run.json'),
      JSON.stringify({ version: 1, runs: [], gone: [], updated }),
    );
    await open();
    made.box.issues.bring.mockResolvedValue({ ...DONE, conflicts: [] });
    await solve();
    await until('opened');
    expect(opened.runs.updatedOf(pull)).toMatchObject({
      ...{ solved: [before], left: ['Left the first time'] },
    });
  });

  it('goes to GitHub only once what Claude made of it has passed', async () => {
    solves();
    claude.red[DONE.tree] = ['lint'];
    claude.gives({ does: DONE });
    await solve();
    expect(await held('failed twice')).toMatchObject({ of: 'checks red' });
    expect(remote.refs[BRANCH]).toBe(HEAD);
    claude.red[DONE.tree] = [];
    solves();
    await again();
    await until('opened');
  });

  it('is asked for again when Claude has not said what it kept', async () => {
    claude.gives({ does: DONE }, { does: DONE });
    await solve();
    expect(await held('failed twice')).toMatchObject({ of: 'nothing given' });
    expect(claude.heard[1]).toContain('`give_solution`');
    solves();
    await again();
    await until('opened');
  });

  it('waits for the person when the review has left something serious', async () => {
    solves();
    claude.reviews({ says: [reviewed(found({ is: 'left', serious: true }))] });
    await solve();
    await held('serious');
    expect(remote.refs[BRANCH]).toBe(HEAD);
    await opened.runs.accept({ run: id() });
    await until('opened');
  });

  it('asks the person which of two to keep, and goes on by itself with the answer', async () => {
    const asked = { title: 'Made up', question: 'Which of the two?', why: 'Made up', options: [] };
    claude.gives({ says: [{ is: 'asked', asked }] });
    solves();
    await solve();
    const { question } = await until('question');
    await opened.runs.answer({ run: id(), question: question.id, text: 'The first' });
    await until('opened');
    expect(claude.heard[1]).toContain('The first');
  });

  it('can be paused and thrown away, and then begins again. Its issue is not touched', async () => {
    claude.gives({ stays: true });
    await solve();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await expect(opened.runs.stop({ run: id() })).rejects.toThrow('moved on');
    await opened.runs.pause({ run: id() });
    await held('paused');
    await opened.runs.throwAway({ run: id() });
    expect(opened.runs.state()).toMatchObject({ runs: [], toSolve: [pull] });
    expect(remote.refs[BRANCH]).toBe(HEAD);
    made.box.issues.keep
      .mockResolvedValueOnce(OURS.tree)
      .mockResolvedValueOnce(CAME)
      .mockResolvedValueOnce(THEN);
    solves();
    await solve();
    await until('opened');
  });

  it('goes on by itself after a pause', async () => {
    claude.gives({ stays: true });
    await solve();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    solves();
    await again();
    await until('opened');
  });
});

describe('a commit that somebody else has put in the branch', () => {
  it('is never lost: it is said, and with a press all begins from it', async () => {
    solves();
    first = ({ name }) => {
      if (name === 'move branch') theirs();
    };
    await solve();
    await held('branch moved');
    expect(remote.refs[BRANCH]).toBe('d'.repeat(40));

    first = () => undefined;
    const now = { ...FILES.head, 'theirs.ts': 'x' };
    const all = { ...FILES.both, 'theirs.ts': 'x' };
    const [theirsToo, whole] = [toldOf(FILES.began, now), toldOf(FILES.now, all)];
    made.box.issues.keep
      .mockResolvedValueOnce(theirsToo.tree)
      .mockResolvedValueOnce(CAME)
      .mockResolvedValueOnce(THEN);
    made.box.issues.outgoing.mockImplementation((_, tree) =>
      Promise.resolve(tree === theirsToo.tree ? theirsToo.told : whole.told),
    );
    const files = [...DONE.files, changed('theirs.ts', { is: 'new', removed: 0 })];
    claude.gives({ does: { tree: whole.tree, files }, says: [KEPT] });
    await send();
    await until('opened');
    expect(made.box.issues.bring.mock.calls.at(-1)).toEqual([id(), CAME, theirsToo.tree]);
    expect(last()).toMatchObject({ parents: ['d'.repeat(40), NOW], files: filesOf(all) });
    expect(run()?.solved).toHaveLength(1);
  });
});

describe('a base that moves again while it is checked', () => {
  const MORE = 'f'.repeat(40);
  const moves = (...times: readonly string[]) => {
    const all = [...times];
    let seen = 0;
    first = ({ name }) => {
      // Each time that it is on the base and is going to GitHub.
      const brought = made.box.issues.bring.mock.calls.length;
      if (name !== 'compare' || brought === seen) return;
      seen = brought;
      const next = all.shift();
      if (next === undefined) return;
      const before = remote.refs.main ?? '';
      remote.commits[next] = { parents: [before], files: remote.commits[before]?.files ?? {} };
      remote.refs.main = next;
    };
  };
  beforeEach(() => {
    made.box.issues.bring
      .mockResolvedValueOnce({ ...MARKED, conflicts: ['a.ts'] })
      .mockResolvedValue({ ...DONE, conflicts: [] });
    solves();
  });

  it('has it once more on the new one, by itself', async () => {
    moves(MORE);
    await solve();
    await until('opened');
    expect(last()?.parents).toEqual([HEAD, MORE]);
    expect(claude.heard).toHaveLength(1);
    expect(run()?.solved).toHaveLength(1);
  });

  it('is said the second time, and a press tries again', async () => {
    moves(MORE, '1'.repeat(40));
    await solve();
    await held('base moves');
    expect(remote.refs[BRANCH]).toBe(HEAD);
    await send();
    await until('opened');
    expect(last()?.parents).toEqual([HEAD, '1'.repeat(40)]);
  });
});

describe('what cannot be updated', () => {
  const change = (more: object) => () => {
    remote.pulls.splice(0, 1, { ...remote.pulls[0], ...more } as never);
  };
  it.each<[string, () => void]>([
    ['is closed', change({ state: 'closed' })],
    ['is in conflict no more', change({ conflict: false })],
    ['goes in another base', change({ base: 'other' })],
    ['is read with another account', () => (remote.account = 'somebody-else')],
  ])('is refused at the press when it %s', async (_, others) => {
    others();
    await expect(solve()).rejects.toThrow('moved on');
    expect(opened.runs.state().runs).toEqual([]);
  });

  it('is one that this program has not opened', async () => {
    await opened.close();
    rmSync(join(dataDir, 'journal.jsonl'));
    await open();
    expect(opened.runs.state().toSolve).toEqual([]);
    await expect(solve()).rejects.toThrow('moved on');
  });

  it.each<[RunTrouble['why'], () => void]>([
    ['pull closed', change({ state: 'closed' })],
    ['no conflict', change({ conflict: false })],
    // GitHub can say it late.
    ['no conflict', () => (remote.refs.main = BEGAN)],
  ])('stops with “%s” when that is so once it begins', async (why, others) => {
    let reads = 0;
    first = ({ name }) => {
      if (name === 'pull' && (reads += 1) === 2) others();
    };
    await solve();
    await held(why);
    expect(made.box.issues.bring).not.toHaveBeenCalled();
    await expect(again()).rejects.toThrow('moved on');
  });

  it('has a file that the copies of GitHub leave out, which would be undone', async () => {
    remote.commits[HEAD] = {
      parents: [BEGAN],
      files: filesOf({ ...FILES.head, 'left-out.ts': 'x' }),
    };
    await solve();
    expect(await held('cannot send')).toEqual({
      ...{ why: 'cannot send', of: 'rewritten', files: ['left-out.ts'] },
    });
  });

  it.each([
    ['a file of the rules', { 'package.json': '{}\n' }, 'package.json', 'unfit'],
    ['a picture', { 'door.png': 'a\0b' }, 'door.png', 'unfit'],
    ['a program', { 'run.sh': { mode: '100755', text: 'x' } }, 'run.sh', 'mode'],
    ['a link', { link: { mode: '120000', text: 'a.ts' } }, 'link', 'mode'],
  ])('has %s, which would not go out as it is', async (_, more, path, of) => {
    const head = { ...FILES.head, ...more };
    const ours = toldOf(FILES.began, head);
    remote.commits[HEAD] = { parents: [BEGAN], files: filesOf(head) };
    made.box.issues.outgoing.mockResolvedValue(ours.told);
    made.box.issues.keep.mockReset().mockResolvedValueOnce(ours.tree).mockResolvedValue(CAME);
    await solve();
    expect(await held('cannot send')).toEqual({
      ...{ why: 'cannot send', of, files: [path] },
    });
    expect(made.box.issues.bring).not.toHaveBeenCalled();
  });

  it('is kept with the words of GitHub when its rules take no such commit', async () => {
    remote.isLinear = true;
    solves();
    await solve();
    expect(await held('not taken')).toMatchObject({
      said: 'This branch must not contain merge commits.',
    });
    remote.isLinear = false;
    await send();
    await until('opened');
  });
});

it('of a run that was kept before is read as it was', async () => {
  solves();
  await solve();
  await until('opened');
  const before = kept();
  await opened.close();
  writeFileSync(join(dataDir, 'run.json'), JSON.stringify(before));
  await open();
  const { onto, solved } = (kept().runs[0] ?? {}) as KeptRun;
  expect({ onto, solved }).toEqual({
    onto: { branch: BRANCH, head: HEAD },
    solved: [{ files: ['a.ts'], words: 'Made up: both are kept' }],
  });
  expect(run()?.now.is).toBe('opened');
});
