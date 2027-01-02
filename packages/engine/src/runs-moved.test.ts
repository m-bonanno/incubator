import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunNow, RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Brought } from '../container/copies.ts';
import { baseReplies } from './fixtures/made-up-github.ts';
import {
  change,
  changed,
  ISSUE,
  found,
  KEPT,
  reviewed,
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
import { GhFailure } from './gh.ts';
import type { KeptRuns } from './run-file.ts';
import { allWritten } from './whole-file.ts';

const FIRST = 'a'.repeat(40);
const SECOND = 'b'.repeat(40);
const THIRD = 'c'.repeat(40);
const FOURTH = 'd'.repeat(40);
/** What the base had when the work began, and what it has now. */
const CAME = 'a'.repeat(40);
const NOW = 'e'.repeat(40);

/** The change on the new base: the same lines, in another place. */
const SAME = change(
  7,
  changed('src/seed.test.ts'),
  changed('src/seed.ts', { lines: '@@ -9 +9 @@\n of the base\n-one\n+two' }),
);
const brought = (one = SAME, ...conflicts: readonly string[]): Brought => ({ ...one, conflicts });
/** The tests alone, on the new base. */
const TESTS = '6'.repeat(40);
/** Git has put the two sides in the file. */
const MARKED = change(
  8,
  changed('src/seed.test.ts'),
  changed('src/seed.ts', {
    lines: '@@ -1 +1,7 @@\n+<<<<<<< 1\n two\n+||||||| 2\n+one\n+=======\n+2\n+>>>>>>> 3',
    marked: true,
  }),
);
const SOLVED = change(9, changed('src/seed.test.ts'), changed('src/seed.ts'));

let dataDir: string;
let gh: ReturnType<typeof pretendGh>;
let made: ReturnType<typeof pretendBox>;
let claude: ReturnType<typeof pretendWork>;
let opened: Awaited<ReturnType<typeof openRuns>>;

const READ = { readAt: 1, account: 'made-up-person', pulls: { total: 0, list: [] } };

/** The base is at the last of these. Each is a tree of another name. */
function baseAt(...commits: readonly string[]): void {
  const branch = { body: { commit: { sha: commits.at(-1) } } };
  gh.says({
    ...onGitHub(),
    ...baseReplies(7, 'main', ...commits),
    'repositories/7/branches/main': branch,
  });
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-moved-'));
  gh = pretendGh(onGitHub());
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  made = pretendBox();
  claude = pretendWork(made);
  made.box.issues.keep.mockResolvedValueOnce(CAME).mockResolvedValue(NOW);
  made.box.issues.bring.mockResolvedValue(brought());
  opened = await openRuns({ dataDir, made, gh, has: { open: READ } });
  await opened.sessions.look();
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
  claude.gives({ does: TEST }, { does: WHOLE });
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
const begin = () => opened.runs.begin(ISSUE);
const again = () => opened.runs.again({ run: id() });
const send = () => opened.runs.send({ run: id(), notPrivate: false, account: 'made-up-person' });
const step = (what: string, name?: string) =>
  run()?.steps.find((one) => one.what === what && one.name === name)?.is;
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
const kept = () =>
  (JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as KeptRuns).runs[0];
/** The base moves while Claude is at the change. */
const movesMeanwhile = () => {
  const { check } = made.box.issues;
  const real = check.getMockImplementation();
  check.mockImplementationOnce((...args) => {
    baseAt(FIRST, SECOND);
    return real?.(...args) ?? Promise.reject(new Error('made up'));
  });
};
const ready = async () => {
  await begin();
  await until('ready');
  made.box.issues.put.mockClear();
  made.box.issues.check.mockClear();
  claude.others.review.heard.length = 0;
};
/** What the weighing of a change that is sent comes to: here its files are not proven. */
const isSent = () =>
  waitFor(() => {
    expect(made.box.issues.outgoing).toHaveBeenCalled();
  });

describe('a change whose base has not moved', () => {
  it('goes on as it was, and says that there was no need', async () => {
    await begin();
    await until('ready');
    expect(made.box.issues.bring).not.toHaveBeenCalled();
    expect([step('base'), step('solve')]).toEqual(['not run', 'not run']);
  });
});

describe('a base that moved while Claude was at work', () => {
  it('has the change on it before the one review, and no other Claude', async () => {
    movesMeanwhile();
    await begin();
    await until('ready');
    expect(made.box.issues.bring.mock.calls).toEqual([[id(), CAME, WHOLE.tree]]);
    expect(kept()).toMatchObject({ commit: SECOND, copied: NOW, at: 'ready' });
    expect(claude.heard).toHaveLength(2);
    expect(claude.others.review.heard).toHaveLength(1);
    expect(made.box.fill.mock.calls.at(-2)?.[1]).toMatchObject({ tree: SAME.tree });
    expect([step('base'), step('solve'), step('before', 'test')]).toEqual([
      ...['green', 'not run', 'green'],
    ]);
  });

  it('has a conflict solved by another session, and then reviewed as any change', async () => {
    made.box.issues.bring.mockResolvedValue(brought(MARKED, 'src/seed.ts'));
    claude.gives({ does: SOLVED, says: [KEPT] });
    movesMeanwhile();
    await begin();
    await until('ready');
    expect(claude.heard[2]).toMatch(/^\/execute-plan-tasks \S+ 1\.3$/);
    const given = made.box.fill.mock.calls[1]?.[1];
    expect(given).toMatchObject({ tree: MARKED.tree });
    expect(JSON.stringify(given)).toContain('`src/seed.ts`');
    expect(JSON.stringify(given)).toContain('**1.3');
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree)).toContain(SOLVED.tree);
    expect([step('solve'), step('after', 'test'), step('review')]).toEqual([
      ...['green', 'green', 'green'],
    ]);
    expect(run()?.files.map(({ path }) => path)).toEqual(['src/seed.test.ts', 'src/seed.ts']);
    // It was never ready before.
    expect(run()?.wasRead).toBeUndefined();
    expect(made.box.issues.only.mock.calls[0]?.[1]).toBe(SOLVED.tree);
  });
});

describe('a conflict', () => {
  beforeEach(() => {
    made.box.issues.bring.mockResolvedValue(brought(MARKED, 'src/seed.ts'));
    movesMeanwhile();
  });

  it('goes back once to who left its marks, and then to the person, who can have it tried again', async () => {
    claude.gives({ does: MARKED }, { does: MARKED }, { does: SOLVED, says: [KEPT] });
    await begin();
    expect(await held('failed twice')).toMatchObject({ of: 'still in conflict' });
    expect(claude.heard[3]).toContain('src/seed.ts');
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree)).not.toContain(MARKED.tree);
    await again();
    await until('ready');
  });

  it('goes back for marks in a file that is too long to be shown, too', async () => {
    const long = {
      path: 'src/seed.ts',
      is: 'changed',
      added: 9,
      removed: 1,
      marked: true,
    } as const;
    claude.gives(
      { does: change(3, changed('src/seed.test.ts'), long), says: [KEPT] },
      { does: SOLVED, says: [KEPT] },
    );
    await begin();
    await until('ready');
    expect(claude.heard[3]).toContain('marks of a conflict: src/seed.ts');
  });

  it('asks the person which of two to keep, and goes on with the answer', async () => {
    const asked = { title: 'Made up', question: 'Which of the two?', why: 'Made up', options: [] };
    claude.gives({ says: [{ is: 'asked', asked }] }, { does: SOLVED, says: [KEPT] });
    await begin();
    const { question } = await until('question');
    await opened.runs.answer({ run: id(), question: question.id, text: 'The first' });
    await until('ready');
    expect(claude.heard[3]).toContain('The first');
  });

  it('can be tried again whatever the reason for which Claude gave up', async () => {
    const gaveUp = { why: 'no test', words: 'Made-up words' } as const;
    claude.gives({ says: [{ is: 'gave up', gaveUp }] }, { does: SOLVED, says: [KEPT] });
    await begin();
    expect(await held('gave up')).toMatchObject({ gaveUp: { words: 'Made-up words' } });
    await again();
    await until('ready');
  });

  it('stops for a file that Claude must not touch, and not for what the base brought', async () => {
    const more = change(3, ...SOLVED.files, changed('package.json'));
    claude.gives({ does: more }, { does: SOLVED, says: [KEPT] });
    await begin();
    expect(await held('protected')).toMatchObject({ files: ['package.json'] });
    await again();
    await until('ready');
    expect(claude.heard[3]).toContain('package.json');
  });
});

describe('a new base', () => {
  it('that is red by itself is said, and Claude is not asked for it', async () => {
    movesMeanwhile();
    let times = 0;
    const real = made.box.issues.copy.getMockImplementation();
    made.box.issues.copy.mockImplementation((...args) => {
      times += 1;
      if (times === 2) made.box.issues.check.mockResolvedValueOnce({ is: 'red', printed: 'x' });
      return real?.(...args) ?? Promise.resolve('copied');
    });
    await begin();
    expect(await held('not green before')).toMatchObject({ names: ['lint'] });
    expect(claude.heard).toHaveLength(2);
    expect(kept()).toMatchObject({ commit: FIRST, copied: CAME, tree: WHOLE.tree });
    // Once it is put right there.
    baseAt(FIRST, SECOND, THIRD);
    await again();
    await until('ready');
    expect(made.box.issues.bring.mock.calls.map(([, from, tree]) => [from, tree])).toEqual([
      ...[
        [CAME, WHOLE.tree],
        [CAME, WHOLE.tree],
      ],
    ]);
    expect(kept()).toMatchObject({ commit: THIRD });
  });

  it('that is put back as it was has its files taken again', async () => {
    movesMeanwhile();
    const { copy, check } = made.box.issues;
    const real = copy.getMockImplementation();
    copy.mockImplementation((...args) => {
      if (copy.mock.calls.length === 2) check.mockResolvedValueOnce({ is: 'red', printed: 'x' });
      return real?.(...args) ?? Promise.resolve('copied');
    });
    await begin();
    await held('not green before');
    baseAt(FIRST);
    await again();
    await until('ready');
    expect(copy).toHaveBeenCalledTimes(3);
    expect(kept()).toMatchObject({ commit: FIRST });
  });

  it('that has all of the change is said', async () => {
    made.box.issues.bring.mockResolvedValue(brought(change(7)));
    movesMeanwhile();
    await begin();
    await held('already there');
  });

  it('whose history was written again is said, and nothing is put on it', async () => {
    await ready();
    const [name = ''] = Object.keys(baseReplies(7, 'main', FIRST));
    gh.says({ ...onGitHub(), [name]: { body: { status: 'diverged' } } });
    await send();
    expect(await held('other now')).toMatchObject({ than: 'history' });
    expect(made.box.issues.bring).not.toHaveBeenCalled();
  });

  it('that GitHub does not tell of is asked for again with a press', async () => {
    await ready();
    gh.says(new GhFailure('no network'));
    await send();
    await held('github');
    baseAt(FIRST, SECOND);
    await send();
    await isSent();
    expect(kept()).toMatchObject({ commit: SECOND });
  });
});

describe('the press that sends', () => {
  it('puts the change on the new base, sees all of it again, and then sends it', async () => {
    await ready();
    claude.only.is = TESTS;
    claude.red[TESTS] = ['test'];
    baseAt(FIRST, SECOND);
    await send();
    await isSent();
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree)).toEqual([...[TESTS, SAME.tree]]);
    // Those of the base, one that fails, and all with the change.
    expect(made.box.issues.check.mock.calls.map(([, name]) => name)).toEqual([
      ...['lint', 'test', 'test', 'lint', 'test'],
    ]);
    expect(claude.others.review.heard).toEqual([]);
    expect(kept()).toMatchObject({ commit: SECOND, tree: SAME.tree, copied: NOW });
  });

  it('waits for another when a file is too long for its lines to be compared', async () => {
    const long = { path: 'src/seed.ts', is: 'changed', added: 1, removed: 1 } as const;
    const unseen = change(7, changed('src/seed.test.ts'), long);
    await begin();
    await until('ready');
    made.box.issues.bring.mockResolvedValue(brought(unseen));
    for (const commits of [[SECOND], [SECOND, THIRD]]) {
      baseAt(FIRST, ...commits);
      await send();
      await waitFor(() => {
        expect(run()).toMatchObject({ now: { is: 'ready' }, commit: commits.at(-1) });
      });
    }
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
  });

  it('does not begin while a trial of the checks is at work', async () => {
    await ready();
    baseAt(FIRST, SECOND);
    opened.now.trial = { is: 'stopping' } as never;
    await expect(send()).rejects.toThrow('already trying');
    await until('ready');
    opened.now.trial = undefined;
    await send();
    await isSent();
  });

  it('sends one of an older version from the commit that it has', async () => {
    await ready();
    await opened.close();
    await allWritten();
    const file = join(dataDir, 'run.json');
    const old = JSON.parse(readFileSync(file, 'utf8')) as { runs: { copied?: string }[] };
    delete old.runs[0]?.copied;
    writeFileSync(file, JSON.stringify(old));
    opened = await openRuns({ dataDir, made, gh, has: { open: READ } });
    baseAt(FIRST, SECOND);
    await send();
    await isSent();
    expect(made.box.issues.bring).not.toHaveBeenCalled();
    expect(kept()).toMatchObject({ commit: FIRST });
  });

  it('waits for another one when the lines are not those that the person read', async () => {
    await ready();
    const other = change(7, changed('src/seed.ts', { lines: '@@ -1 +1 @@\n-one\n+three' }));
    made.box.issues.bring.mockResolvedValue(brought(other));
    baseAt(FIRST, SECOND);
    await send();
    await waitFor(() => {
      expect(kept()).toMatchObject({ commit: SECOND, at: 'ready' });
    });
    await until('ready');
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
    await send();
    await isSent();
  });

  it('waits for another one after Claude has solved a conflict', async () => {
    await ready();
    made.box.issues.bring.mockResolvedValue(brought(MARKED, 'src/seed.ts'));
    claude.gives({ does: SOLVED, says: [KEPT] });
    baseAt(FIRST, SECOND);
    await send();
    await waitFor(() => {
      expect(claude.others.review.heard).toHaveLength(1);
    });
    await until('ready');
    expect(claude.others.text.heard).toHaveLength(2);
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
    expect(run()?.out?.branch).toBeTruthy();
    // And again after the program was closed.
    expect(run()?.wasRead).toBe(true);
    await opened.close();
    opened = await openRuns({ dataDir, made, gh, has: { open: READ } });
    expect(run()?.wasRead).toBe(true);
  });

  it('keeps with each conflict what the review after it put right', async () => {
    await ready();
    made.box.issues.bring.mockResolvedValue(brought(MARKED, 'src/seed.ts'));
    const words = (is: string) => ({
      files: ['src/seed.ts'],
      words: 'Made up: both are kept',
      fixed: [is],
    });
    for (const [times, what] of ['First', 'Second'].entries()) {
      claude.gives({ does: SOLVED, says: [KEPT] });
      claude.reviews({ says: [reviewed(found({ what }), found({ is: 'left', what: 'Left' }))] });
      if (times === 0) baseAt(FIRST, SECOND);
      else baseAt(SECOND, THIRD);
      await send();
      await waitFor(() => {
        expect(run()?.solved).toHaveLength(times + 1);
        expect(run()?.now.is).toBe('ready');
      });
    }
    expect(run()?.solved).toEqual([words('First'), words('Second')]);
  });

  it('has Claude put right what is red only with the two together', async () => {
    await ready();
    claude.red[SAME.tree] = ['lint'];
    claude.gives({ does: SOLVED, says: [KEPT] });
    baseAt(FIRST, SECOND);
    await send();
    await waitFor(() => {
      expect(claude.others.review.heard).toHaveLength(1);
    });
    await until('ready');
    expect(claude.heard[2]).toMatch(/^\/execute-plan-tasks \S+ 1\.3\n\n.*not green: lint/);
    expect(claude.heard[2]).toContain('lint printed');
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
  });

  it('leaves no check red of before Claude was given it back', async () => {
    await ready();
    claude.red[SAME.tree] = ['lint'];
    claude.red[SOLVED.tree] = ['test'];
    claude.gives({ does: SOLVED, says: [KEPT] }, { does: SOLVED, says: [KEPT] });
    baseAt(FIRST, SECOND);
    await send();
    await held('failed twice');
    const red = (run()?.steps ?? []).filter(({ is }) => is === 'red');
    expect(red.map(({ what, name }) => [what, name])).toEqual([['after', 'test']]);
  });

  it('says it when the base moves each time', async () => {
    await ready();
    const { bring } = made.box.issues;
    baseAt(FIRST, SECOND);
    bring
      .mockImplementationOnce(() => {
        baseAt(FIRST, SECOND, THIRD);
        return Promise.resolve(brought());
      })
      .mockImplementationOnce(() => {
        baseAt(FIRST, SECOND, THIRD, FOURTH);
        return Promise.resolve(brought());
      });
    await send();
    await held('base moves');
    expect(bring).toHaveBeenCalledTimes(2);
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
    await send();
    await isSent();
    expect(kept()).toMatchObject({ commit: FOURTH });
  });

  it('is asked for again after a pause', async () => {
    await ready();
    const isThere = Promise.withResolvers<undefined>();
    const answers = Promise.withResolvers<'copied'>();
    made.box.issues.copy.mockImplementationOnce(() => {
      isThere.resolve(undefined);
      return answers.promise;
    });
    baseAt(FIRST, SECOND);
    await send();
    await isThere.promise;
    expect(run()?.now).toEqual({ is: 'at work' });
    expect(step('base')).toBe('running');
    await opened.runs.pause({ run: id() });
    answers.resolve('copied');
    await held('paused');
    expect(run()?.files).toHaveLength(2);
    await again();
    await until('ready');
    expect(kept()).toMatchObject({ commit: SECOND });
    expect(made.box.issues.outgoing).not.toHaveBeenCalled();
  });

  it('has the solved change read by one that is not told what the review before had found', async () => {
    await ready();
    made.box.issues.bring.mockResolvedValue(brought(MARKED, 'src/seed.ts'));
    claude.gives({ does: SOLVED, says: [KEPT] });
    baseAt(FIRST, SECOND);
    await send();
    await waitFor(() => {
      expect(claude.others.review.heard).toHaveLength(1);
    });
    await until('ready');
    // Only the two that write the text have it.
    const plans = made.box.fill.mock.calls.map(([, files]) => JSON.stringify(files));
    expect(plans.filter((one) => one.includes('REVIEW.md'))).toHaveLength(2);
  });
});
