import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FromLead, RunNow, RunTrouble } from '@monster-oven/core';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Given } from '../container/copies.ts';
import { baseReplies, issueReply } from './fixtures/made-up-github.ts';
import {
  change,
  changed,
  found,
  ISSUE,
  KEPT,
  onGitHub,
  openRuns,
  pretendWork,
  REVIEWED,
  reviewed,
  TEST,
  WHOLE,
  WROTE,
  type Now,
} from './fixtures/made-up-run.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import type { KeptRuns } from './run-file.ts';
import { allWritten } from './whole-file.ts';

const FIRST = 'a'.repeat(40);
const SECOND = 'b'.repeat(40);
const CAME = 'a'.repeat(40);
const NOW = 'e'.repeat(40);
const WISH = 'Made up: a darker green';
/** The work with what was asked for. */
const DARKER = change(3, ...WHOLE.files, changed('src/colour.ts'));
const DARKEST = change(4, ...WHOLE.files, changed('src/colour.ts', { added: 2 }));
const SINCE = [changed('src/colour.ts')];
const answered = (words = 'Made up: it is darker', notTried = ''): FromLead => ({
  is: 'answered',
  answer: { words, notTried, notTriedInPull: notTried },
});

let dataDir: string;
let gh: ReturnType<typeof pretendGh>;
let made: ReturnType<typeof pretendBox>;
let claude: ReturnType<typeof pretendWork>;
let opened: Awaited<ReturnType<typeof openRuns>>;

const READ = { readAt: 1, account: 'made-up-person', pulls: { total: 0, list: [] } };
const open = async () => {
  opened = await openRuns({ dataDir, made, gh, has: { open: READ } });
  await opened.sessions.look();
};

const prepare = () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-asked-'));
  gh = pretendGh({ ...onGitHub(), ...baseReplies(7, 'main', FIRST) });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  made = pretendBox();
  claude = pretendWork(made);
  made.box.issues.keep.mockResolvedValue(NOW);
  made.box.issues.between.mockResolvedValue(SINCE);
};
const close = async () => {
  await opened.close();
  await waitFor(() => {
    expect(opened.runs.isAtWork()).toBe(false);
  });
  vi.restoreAllMocks();
};

const run = () => opened.runs.state().runs[0];
const id = () => run()?.id ?? '';
const ask = (text = WISH) => opened.runs.ask({ run: id(), text });
const back = () => opened.runs.back({ run: id() });
const write = (text: string, at = run()?.asked?.length ?? 0) =>
  opened.runs.keep({ run: id(), at, text });
const send = () => opened.runs.send({ run: id(), notPrivate: false, account: 'made-up-person' });
const step = (what: string, name?: string) =>
  run()?.steps.find((one) => one.what === what && one.name === name)?.is;
const until = <Is extends RunNow['is']>(is: Is): Promise<Now<Is>> =>
  waitFor(() => {
    const now = run()?.now;
    expect(now?.is).toBe(is);
    return now as Now<Is>;
  });

/** Done once, as its many writings can take seconds: each test has a copy of its folder. */
async function finish(): Promise<string> {
  prepare();
  made.box.issues.keep.mockResolvedValueOnce(CAME);
  await open();
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
  claude.gives({ does: TEST }, { does: WHOLE });
  claude.reviews({ says: [reviewed(found({ is: 'left', what: 'Made up: left there' }))] });
  await opened.runs.begin(ISSUE);
  await until('ready');
  await close();
  return dataDir;
}
const finished = await finish();

beforeEach(async () => {
  prepare();
  cpSync(finished, dataDir, { recursive: true });
  claude.copy.is = WHOLE;
  await open();
});
afterAll(() => {
  rmSync(finished, { recursive: true, force: true, maxRetries: 5 });
});
afterEach(async () => {
  await close();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
});

const held = async (why: RunTrouble['why']) => {
  const { trouble } = await until('held');
  expect(trouble.why).toBe(why);
  return trouble;
};
const kept = () =>
  (JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as KeptRuns).runs[0];
/** What goes to GitHub, and what the person reads before it. */
const workOf = (one = kept()) => {
  const { commit, copied, tree, tests, files, review, pull, steps, at } = one ?? {};
  return { commit, copied, tree, tests, files, review, pull, steps, at };
};
/** All that the session of the request found when it began. */
const given = () => JSON.stringify(made.box.fill.mock.calls[0]?.[1]);
/** The program is closed and opened again. */
const reopen = async () => {
  await opened.close();
  await open();
};

describe('a change that is asked of a finished work', () => {
  it('is made by a session of its own, from the work as it was read', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
    const [session = ''] = made.box.fill.mock.calls[0] ?? [];
    expect(session).not.toBe(id());
    expect(session.slice(0, 24)).toBe(id().slice(0, 24));
    expect(claude.heard).toEqual(['/execute-plan-tasks /work/plan/12.PLAN.md 1.4']);
    expect(made.box.fill.mock.calls[0]?.[1]).toMatchObject({ issue: id(), tree: WHOLE.tree });
    for (const words of [`> ${WISH}`, '> Made-up text', 'Made up: left there']) {
      expect(given()).toContain(words);
    }
  });

  it('goes through the checks, the second reading and the text again, and waits for a yes', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
    for (const what of ['asked', 'review', 'text']) expect(step(what)).toBe('green');
    for (const what of ['after', 'last']) expect(step(what, 'test')).toBe('green');
    expect(run()?.files).toHaveLength(3);
    expect(run()?.review?.findings).toEqual([]);
    expect(claude.others.review.heard).toHaveLength(1);
    expect(claude.others.text.heard).toHaveLength(1);
    expect(kept()).not.toHaveProperty('out.yes');
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
  });

  it('is wanted as the issue is, for who reads it again and who writes its text', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
    const [, review, text] = made.box.fill.mock.calls.map(([, files]) => JSON.stringify(files));
    expect(review).toContain(`> ${WISH}`);
    expect(text).toContain(`> ${WISH}`);
  });

  it('shows what was asked, what Claude answers, and what has changed since it was read', async () => {
    claude.gives({ does: DARKER, says: [answered(undefined, 'Made up: not seen on a phone')] });
    await ask();
    expect(run()?.asked).toEqual([{ text: WISH }]);
    await until('ready');
    const [file] = SINCE;
    expect(run()?.asked).toEqual([
      {
        text: WISH,
        answer: { words: 'Made up: it is darker', notTried: 'Made up: not seen on a phone' },
        files: [{ path: file?.path, is: 'changed', added: 1, removed: 1 }],
      },
    ]);
    // For the second reading, and then for the person.
    const both = [id(), WHOLE.tree, DARKER.tree];
    expect(made.box.issues.between.mock.calls).toEqual([both, both]);
    expect(opened.runs.changes({ run: id(), since: true })).toEqual(SINCE);
    expect(opened.runs.changes({ run: id() })).toHaveLength(3);
    expect(run()?.pull?.body).toContain('Made up: not seen on a phone');
  });

  it('is not answered yet while its text is being written', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    claude.writes({ stays: true });
    await ask();
    await waitFor(() => {
      expect(claude.others.text.heard).toHaveLength(1);
    });
    expect(run()?.asked).toEqual([{ text: WISH }]);
  });

  it('is told once again that it has to answer', async () => {
    claude.gives({ does: DARKER }, { says: [answered()] });
    await ask();
    await until('ready');
    expect(claude.heard[1]).toContain('`give_answer`');
  });

  it('goes back to Claude once with the checks that are red, and then stops', async () => {
    claude.red[DARKER.tree] = ['lint'];
    claude.gives({ does: DARKER, says: [answered()] }, {});
    await ask();
    expect(await held('failed twice')).toMatchObject({ of: 'checks red' });
    expect(claude.heard[1]).toContain('lint printed');
    expect(run()?.back).toBe('as it was');
  });

  it('can ask the person something', async () => {
    const asked = { title: 'Made up', question: 'Which green?', why: 'x', options: [] };
    claude.gives({ says: [{ is: 'asked', asked }] }, { does: DARKER, says: [answered()] });
    await ask();
    const { question } = await until('question');
    await opened.runs.answer({ run: id(), question: question.id, text: 'The dark one' });
    await until('ready');
    expect(claude.heard[1]).toContain('The dark one');
    expect(run()?.asked).toHaveLength(1);
  });

  it('can be followed by another, which knows of the one before', async () => {
    claude.gives(
      { does: DARKER, says: [answered()] },
      { does: DARKEST, says: [answered('Made up: darker still')] },
    );
    await ask();
    await until('ready');
    made.box.fill.mockClear();
    await ask('Made up: more');
    await until('ready');
    expect(made.box.fill.mock.calls[0]?.[1]).toMatchObject({ tree: DARKER.tree });
    for (const words of [`> ${WISH}`, '> Made up: more', 'Made up: it is darker']) {
      expect(given()).toContain(words);
    }
    expect(run()?.asked?.map(({ text }) => text)).toEqual([WISH, 'Made up: more']);
    expect(made.box.issues.between).toHaveBeenLastCalledWith(id(), DARKER.tree, DARKEST.tree);
  });

  it('is asked once when it is pressed twice, and not of a work that is not finished', async () => {
    claude.gives({ stays: true });
    await Promise.all([ask(), ask()]);
    await until('at work');
    expect(run()).not.toHaveProperty('canAsk');
    expect(run()?.asked).toHaveLength(1);
    await expect(ask('Made up: another')).rejects.toMatchObject({ kind: 'moved on' });
  });

  it('is not begun when it could not be written', async () => {
    const before = workOf();
    opened.refuses.write = true;
    await expect(ask()).rejects.toMatchObject({ kind: 'not saved' });
    opened.refuses.write = false;
    expect(run()?.now.is).toBe('ready');
    expect(step('asked')).toBeUndefined();
    expect(workOf()).toEqual(before);
    expect(claude.heard).toEqual([]);
  });
});

describe('a request with which the work becomes large', () => {
  const LARGE = change(5, ...WHOLE.files, changed('src/colour.ts', { added: 401 }));
  const baseMoves = () => {
    gh.says({
      ...{ ...onGitHub(), ...baseReplies(7, 'main', FIRST, SECOND) },
      'repositories/7/branches/main': { body: { commit: { sha: SECOND } } },
    });
  };
  const asks = async () => {
    claude.gives({ does: LARGE, says: [answered()] });
    await ask();
    await until('ready');
  };

  it('is shown, and Claude is not sent back to make it smaller', async () => {
    await asks();
    expect(claude.heard).toHaveLength(1);
    expect(run()?.files).toHaveLength(3);
    expect(run()?.asked?.[0]?.answer?.words).toBe('Made up: it is darker');
    for (const [, files] of made.box.fill.mock.calls) {
      expect(JSON.stringify(files)).not.toContain('400 lines');
    }
  });

  it('is shown too when it is the second reading that makes it large', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    claude.reviews({ does: LARGE, says: [REVIEWED] });
    await ask();
    await until('ready');
    expect(claude.others.review.heard).toHaveLength(1);
  });

  it('goes to GitHub with one press, also on a base that has moved', async () => {
    await asks();
    baseMoves();
    made.box.issues.bring.mockResolvedValueOnce({ ...change(7, ...LARGE.files), conflicts: [] });
    await send();
    await waitFor(() => {
      expect(made.box.issues.outgoing).toHaveBeenCalledWith(id(), change(7).tree);
    });
  });

  it('can have a conflict solved', async () => {
    await asks();
    baseMoves();
    const conflicts = ['src/colour.ts'];
    made.box.issues.bring.mockResolvedValueOnce({ ...change(7, ...LARGE.files), conflicts });
    claude.gives({ does: change(8, ...LARGE.files), says: [KEPT] });
    await send();
    await waitFor(() => {
      expect(run()).toMatchObject({ now: { is: 'ready' }, solved: [{ files: conflicts }] });
    });
    expect(claude.heard).toHaveLength(2);
  });
});

describe('a request that an older version had stopped for the limit', () => {
  const OLD = 'Made up: keep only what the issue needs, within the limit';
  beforeEach(async () => {
    claude.red[DARKER.tree] = ['lint'];
    claude.gives({ does: DARKER, says: [answered()] }, { does: DARKER });
    await ask();
    await held('failed twice');
    await opened.close();
    const path = join(dataDir, 'run.json');
    const all = JSON.parse(readFileSync(path, 'utf8')) as { runs: object[] };
    const trouble = { why: 'failed twice', of: 'too large now' };
    Object.assign(all.runs[0] ?? {}, { owed: OLD, trouble });
    writeFileSync(path, JSON.stringify(all));
    claude.red[DARKER.tree] = [];
    claude.heard.length = 0;
    await open();
  });

  it('is looked at as it is, and Claude is not told of it again', async () => {
    await opened.runs.again({ run: id() });
    await until('ready');
    expect(run()?.asked?.[0]?.files).toHaveLength(SINCE.length);
    expect(claude.heard.join()).not.toContain(OLD);
  });

  it('gives Claude the hint alone, when there is one', async () => {
    claude.gives({ says: [answered()] });
    await opened.runs.again({ run: id(), hint: 'Made-up hint' });
    await until('ready');
    expect(claude.heard.join()).toContain('Made-up hint');
    expect(claude.heard.join()).not.toContain(OLD);
  });
});

describe('the answer to what was asked', () => {
  /** What Claude has to answer, whatever the program has told it meanwhile. */
  const isAskedAgain = (heard = '') => {
    expect(heard).toContain(`> ${WISH}`);
    expect(heard).toContain('`give_answer`');
  };

  it('is asked for again with the words of the person, when a check is red', async () => {
    claude.red[DARKER.tree] = ['lint'];
    claude.gives(
      { does: DARKER, says: [answered()] },
      { does: DARKEST, says: [answered('Made up: it is darker, as asked')] },
    );
    await ask();
    await until('ready');
    expect(claude.heard[0]).not.toContain(WISH);
    isAskedAgain(claude.heard[1]);
    expect(run()?.asked?.[0]?.answer?.words).toBe('Made up: it is darker, as asked');
  });

  it('stays the one of before, when Claude gives no other', async () => {
    claude.red[DARKER.tree] = ['lint'];
    claude.gives({ does: DARKER, says: [answered()] }, { does: DARKEST });
    await ask();
    await until('ready');
    expect(run()?.asked?.[0]?.answer?.words).toBe('Made up: it is darker');
  });

  it('is asked for again after a question of its own, and after a hint', async () => {
    const asked = { title: 'Made up', question: 'Which green?', why: 'x', options: [] };
    claude.red[DARKER.tree] = ['lint'];
    claude.gives(
      { says: [{ is: 'asked', asked }] },
      { does: DARKER, says: [answered()] },
      { does: DARKER },
      { does: DARKEST },
    );
    await ask();
    const { question } = await until('question');
    await opened.runs.answer({ run: id(), question: question.id, text: 'The dark one' });
    await held('failed twice');
    await waitFor(() => {
      expect(opened.runs.isAtWork()).toBe(false);
    });
    await opened.runs.again({ run: id(), hint: 'Made-up hint' });
    await until('ready');
    isAskedAgain(claude.heard[1]);
    expect(claude.heard[3]).toContain('> Made-up hint');
    isAskedAgain(claude.heard[3]);
  });
});

describe('the tests that the person had read', () => {
  /** What the second reading found beside the repository. */
  const given = (name: string) => {
    const { plan } = made.box.fill.mock.calls[1]?.[1] as unknown as Given;
    return plan.find((one) => one.name === name)?.text;
  };

  it('are given to the second reading, where a request has taken lines out of them', async () => {
    const less = changed('src/seed.test.ts', { added: 0, lines: '@@ -1 +0,0 @@\n-a good test' });
    const long = { path: 'src/long.test.ts', is: 'deleted', added: 0, removed: 9_000 } as const;
    made.box.issues.between.mockResolvedValue([less, long, ...SINCE]);
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
    expect(made.box.issues.between.mock.calls[0]).toEqual([id(), WHOLE.tree, DARKER.tree]);
    const text = given('12.TESTS.md');
    expect(text).toContain('> -a good test');
    expect(text).toMatch(/src\/long\.test\.ts, deleted\n\nLines taken out: 9000/);
    expect(text).not.toContain('src/colour.ts');
  });

  it('are not spoken of when none has lost a line', async () => {
    const more = changed('src/seed.test.ts', { removed: 0 });
    made.box.issues.between.mockResolvedValue([more, ...SINCE]);
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
    expect(given('12.TICKET.md')).toContain(`> ${WISH}`);
    expect(given('12.TESTS.md')).toBeUndefined();
  });
});

describe('a request for which Claude changes nothing', () => {
  const NO = 'Made up: that is another piece of work';

  it('leaves the work as it was read, with nothing to do again, and says why', async () => {
    const before = workOf();
    claude.gives({ says: [answered(NO)] });
    await ask();
    await until('ready');
    await allWritten();
    expect(workOf()).toEqual(before);
    expect(run()?.asked).toEqual([{ text: WISH, answer: { words: NO, notTried: '' }, files: [] }]);
    expect(run()).not.toHaveProperty('back');
    expect(claude.others.review.heard).toEqual([]);
    expect(made.box.issues.check).not.toHaveBeenCalled();
  });

  it('is the same when it gives up, whatever it has left in its copy', async () => {
    const before = workOf();
    const gaveUp = { why: 'larger', words: NO } as const;
    claude.gives({ does: DARKER, says: [{ is: 'gave up', gaveUp }] });
    await ask();
    await until('ready');
    await allWritten();
    expect(workOf()).toEqual(before);
    expect(run()?.asked?.at(-1)).toMatchObject({ answer: { words: NO }, files: [] });
  });

  it('does not take away the way back from the request before it', async () => {
    const before = workOf();
    claude.gives({ does: DARKER, says: [answered()] }, { says: [answered(NO)] });
    await ask();
    await until('ready');
    await ask('Made up: another');
    await until('ready');
    expect(run()?.back).toBe('as it was');
    await back();
    expect(workOf()).toEqual(before);
    // The words of both, as both go away.
    expect(run()?.unsent).toBe(`${WISH}\n\nMade up: another`);
  });
});

describe('the way back to how it was', () => {
  const asks = async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await until('ready');
  };

  it('has the same work as before the request, ready to be sent, and what was asked', async () => {
    const before = workOf();
    await asks();
    expect(workOf()).not.toEqual(before);
    await back();
    expect(run()).toMatchObject({ now: { is: 'ready' }, canAsk: true, wentBack: 'as it was' });
    expect(workOf()).toEqual(before);
    expect(run()).not.toHaveProperty('asked');
    expect(run()).not.toHaveProperty('back');
    expect(run()?.unsent).toBe(WISH);
    await write('');
    await send().catch(() => undefined);
    await waitFor(() => {
      expect(made.box.issues.outgoing).toHaveBeenCalledWith(id(), WHOLE.tree);
    });
  });

  it('is there when what was asked does not work out, and after the program was closed', async () => {
    const before = workOf();
    claude.red[DARKER.tree] = ['lint'];
    claude.gives({ does: DARKER, says: [answered()] }, {});
    await ask();
    await held('failed twice');
    await reopen();
    await back();
    expect(run()?.now.is).toBe('ready');
    expect(workOf()).toEqual(before);
  });

  it('is there when it was paused, and not while Claude is at work', async () => {
    const before = workOf();
    claude.gives({ stays: true });
    await ask();
    await until('at work');
    expect(run()).not.toHaveProperty('back');
    await expect(back()).rejects.toMatchObject({ kind: 'moved on' });
    await opened.runs.pause({ run: id() });
    await held('paused');
    await back();
    expect(workOf()).toEqual(before);
  });

  it('goes one step back, and keeps what was being written too', async () => {
    await asks();
    const one = workOf();
    claude.gives({ does: DARKEST, says: [answered()] });
    await ask('Made up: more');
    await until('ready');
    await write('Made up: half of a thought');
    await back();
    expect(workOf()).toEqual(one);
    expect(run()?.asked).toHaveLength(1);
    expect(run()?.unsent).toBe('Made up: more\n\nMade up: half of a thought');
    expect(run()).not.toHaveProperty('back');
  });

  it('is not there a second time when the new base stops it, and keeps the request before', async () => {
    await asks();
    await until('ready');
    claude.gives({ does: DARKEST, says: [answered()] });
    await ask('Made up: more');
    await until('ready');
    gh.says({
      ...{ ...onGitHub(), ...baseReplies(7, 'main', FIRST, SECOND) },
      'repositories/7/branches/main': { body: { commit: { sha: SECOND } } },
    });
    made.box.issues.bring.mockResolvedValue({ ...change(7, ...WHOLE.files), conflicts: [] });
    claude.red[change(7).tree] = ['lint'];
    claude.gives({ stays: true });
    await send();
    await until('at work');
    await waitFor(() => {
      expect(step('solve')).toBe('running');
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    await back();
    await waitFor(() => {
      expect(run()).toMatchObject({ wentBack: 'on the new base', now: { is: 'at work' } });
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    expect(run()).not.toHaveProperty('back');
    expect(run()?.asked?.map(({ text }) => text)).toEqual([WISH]);
  });

  it('deletes the session of the request', async () => {
    claude.gives({ stays: true });
    await ask();
    await until('at work');
    const [session = ''] = made.box.fill.mock.calls[0] ?? [];
    await opened.runs.pause({ run: id() });
    await held('paused');
    await back();
    await waitFor(() => {
      expect(made.box.forget).toHaveBeenCalledWith(session);
    });
  });

  it('puts the work on the repository as it is now, when that has changed meanwhile', async () => {
    await asks();
    // Its base stays the same until the next press.
    expect(run()?.wasRead).toBeUndefined();
    expect([step('base'), step('solve')]).toEqual(['not run', 'not run']);
    gh.says({
      ...{ ...onGitHub(), ...baseReplies(7, 'main', FIRST, SECOND) },
      'repositories/7/branches/main': { body: { commit: { sha: SECOND } } },
    });
    const moved = change(7, ...WHOLE.files, changed('src/colour.ts'));
    const conflicts = ['src/colour.ts'];
    made.box.issues.bring.mockResolvedValueOnce({ ...moved, conflicts });
    claude.gives({ does: change(8, ...moved.files), says: [KEPT] });
    await send();
    await until('ready');
    expect(run()?.back).toBe('on the new base');
    expect(run()?.wasRead).toBe(true);

    made.box.issues.bring.mockResolvedValueOnce({ ...change(9, ...WHOLE.files), conflicts: [] });
    await back();
    await until('ready');
    expect(made.box.issues.bring).toHaveBeenLastCalledWith(id(), CAME, WHOLE.tree);
    expect(run()).toMatchObject({ commit: SECOND, unsent: WISH });
    expect(run()?.pull?.body).toContain('Made-up words');
    expect(run()).not.toHaveProperty('back');
    // Nobody has pressed.
    expect(kept()).not.toHaveProperty('out.yes');
  });
});

it('keeps what was put right in the words on a conflict, when a change is asked after it', async () => {
  gh.says({
    ...{ ...onGitHub(), ...baseReplies(7, 'main', FIRST, SECOND) },
    'repositories/7/branches/main': { body: { commit: { sha: SECOND } } },
  });
  const conflicts = [WHOLE.files[0]?.path ?? ''];
  made.box.issues.bring.mockResolvedValueOnce({ ...change(7, ...WHOLE.files), conflicts });
  claude.gives({ does: change(8, ...WHOLE.files), says: [KEPT] });
  claude.reviews(...['First', 'Second'].map((what) => ({ says: [reviewed(found({ what }))] })));
  await send();
  await waitFor(() => {
    expect(run()).toMatchObject({ now: { is: 'ready' }, solved: [{ fixed: ['First'] }] });
  });
  claude.gives({ does: DARKER, says: [answered()] });
  await ask();
  await until('ready');
  expect(run()?.solved).toMatchObject([{ fixed: ['First', 'Second'] }]);
});

describe('a request that waits for its turn', () => {
  it('can be taken back before Claude begins, with nothing lost', async () => {
    const before = workOf();
    gh.says({ ...onGitHub(), ...issueReply(7, 13), ...baseReplies(7, 'main', FIRST) });
    const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 13);
    await opened.next.mark({ seen, size: 'short', after: null });
    claude.gives({ stays: true });
    await opened.runs.begin({ repository: 7, number: 13 });
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });

    await ask();
    await until('waiting');
    expect(run()?.back).toBe('as it was');
    await back();
    await until('ready');
    expect(workOf()).toEqual(before);
    expect(run()?.unsent).toBe(WISH);
    const [, other] = opened.runs.state().runs;
    await opened.runs.pause({ run: other?.id ?? '' });
    await waitFor(() => {
      expect(opened.runs.isAtWork()).toBe(false);
    });
    expect(claude.heard).toHaveLength(1);
  });
});

describe('what the person writes and has not asked for', () => {
  it('is there after the program was closed, and goes away with the request', async () => {
    await write('Made up: a dark');
    await reopen();
    expect(run()?.unsent).toBe('Made up: a dark');
    claude.gives({ stays: true });
    await ask();
    expect(run()).not.toHaveProperty('unsent');
  });

  it('does not let the work go to GitHub, until it is deleted', async () => {
    await write(WISH);
    await expect(send()).rejects.toMatchObject({ kind: 'moved on' });
    await write('  ');
    await send();
    await waitFor(() => {
      expect(made.box.issues.outgoing).toHaveBeenCalled();
    });
  });

  it('is nothing when it comes after its request', async () => {
    claude.gives({ does: DARKER, says: [answered()] });
    await ask();
    await write(WISH, 0);
    await until('ready');
    await write(WISH, 0);
    expect(run()).not.toHaveProperty('unsent');
  });
});

it('writes the text with what the person has asked for, by the same rules', async () => {
  claude.gives({ does: DARKER, says: [answered()] });
  claude.writes({ says: [WROTE] });
  await ask();
  await until('ready');
  expect(run()?.pull?.title).toBe('fix: made-up title');
  expect(run()?.pull?.body).toContain('Closes #12');
});
