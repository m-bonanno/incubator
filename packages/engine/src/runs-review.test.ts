import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { RunNow, RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  change,
  changed,
  found,
  ISSUE,
  onGitHub,
  openRuns,
  pretendWork,
  REVIEWED,
  reviewed,
  TEST,
  WHOLE,
  WROTE,
  type Turn,
  type Now,
} from './fixtures/made-up-run.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { reviewCommand } from './review-words.ts';

let dataDir: string;
let gh: ReturnType<typeof pretendGh>;
let made: ReturnType<typeof pretendBox>;
let claude: ReturnType<typeof pretendWork>;
let opened: Awaited<ReturnType<typeof openRuns>>;

async function open(): Promise<void> {
  made = pretendBox();
  claude = pretendWork(made);
  opened = await openRuns({ dataDir, made, gh });
  await opened.sessions.look();
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-review-'));
  gh = pretendGh(onGitHub());
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await open();
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
  claude.gives({ does: TEST }, { does: WHOLE });
});
afterEach(async () => {
  await opened.close();
  // What was stopped still writes where it got to, in the folder that goes away.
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
const heardBy = (does: 'review' | 'text') => claude.others[does].heard;
const hears = (does: 'review' | 'text', times = 1) =>
  waitFor(() => {
    expect(heardBy(does)).toHaveLength(times);
  });
/** What the session of a review or of a text found when it began. */
const givenTo = (session: string) =>
  made.box.fill.mock.calls.filter(([one]) => one === session).map(([, files]) => files);
const sessionsOf = (does: 'review' | 'text') => [
  ...new Set(
    made.runs
      .filter(({ told }) => told.some((one) => one.do === 'begin' && one.does === does))
      .map(({ what }) => what.session),
  ),
];
/** The change once the review has put something right, and its tests alone. */
const FIXED = change(
  5,
  changed('src/seed.test.ts', { added: 4 }),
  changed('src/seed.ts', { added: 2 }),
);
const FIXED_TESTS = '6'.repeat(40);
const putRight = () => {
  claude.only.is = FIXED_TESTS;
  claude.red[FIXED_TESTS] = ['test'];
};
const SERIOUS = reviewed(found({ serious: true, is: 'left' }));

describe('the review', () => {
  it('is of a session that knows the issue and the change, and nothing of who wrote it', async () => {
    await begin();
    await until('ready');
    const [session = ''] = sessionsOf('review');
    expect(session).not.toBe(id());
    expect(session.slice(0, 24)).toBe(id().slice(0, 24));
    expect(heardBy('review')).toEqual([reviewCommand()]);
    const [given] = givenTo(session);
    expect(given).toMatchObject({
      ...{ issue: id(), tree: WHOLE.tree, plan: [{ name: '12.TICKET.md' }] },
    });
    expect(JSON.stringify(given)).toContain('> Made-up text');
    expect(JSON.stringify(given)).not.toContain('PLAN.md');
  });

  it('has what it put right seen again: its tests fail without the change, and all passes', async () => {
    putRight();
    claude.reviews({ does: FIXED, says: [reviewed(found())] });
    await begin();
    await until('ready');
    expect(made.box.issues.only.mock.calls).toEqual([[id(), FIXED.tree, ['src/seed.test.ts']]]);
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree).slice(2)).toEqual([
      ...[FIXED_TESTS, FIXED.tree],
    ]);
    expect([step('fails again'), step('last', 'lint'), step('last', 'test')]).toEqual([
      ...['green', 'green', 'green'],
    ]);
    expect(opened.runs.changes({ run: id() })).toEqual(FIXED.files);
    expect(run()?.review).toEqual({ findings: [found()], notTried: '' });
    // Who writes the text sees the change as it is now, and what was found.
    const [given] = givenTo(sessionsOf('text')[0] ?? '');
    expect(given).toMatchObject({
      tree: FIXED.tree,
      plan: [{ name: '12.TICKET.md' }, { name: '12.REVIEW.md' }],
    });
  });

  it('has no process of Claude left while the program tries what it did', async () => {
    const there: number[] = [];
    claude.reviews({ does: FIXED, says: [REVIEWED], stays: false });
    const real = made.box.issues.only.getMockImplementation();
    made.box.issues.only.mockImplementation((...what) => {
      there.push(made.there.size);
      return real?.(...what) ?? Promise.resolve('');
    });
    await begin();
    await until('ready');
    expect(there).toEqual([0]);
  });

  it.each([
    ['tests that pass without the change', 'test passes', () => (claude.red[FIXED_TESTS] = [])],
    ['a check that is red', 'checks red', () => (claude.red[FIXED.tree] = ['lint'])],
  ])('goes back once to who made it, for %s', async (_, of, arrange) => {
    putRight();
    arrange();
    claude.reviews({ does: FIXED, says: [REVIEWED] }, { does: FIXED, says: [REVIEWED] });
    await begin();
    expect(await held('failed twice')).toMatchObject({ of });
    expect(heardBy('review')).toHaveLength(2);
    expect(heardBy('review')[1]).toContain('`give_review` again');
    expect(sessionsOf('review')).toHaveLength(1);
    expect(heardBy('text')).toEqual([]);
  });

  it('is asked once more when its turn ended and nothing was given', async () => {
    claude.reviews({}, {});
    await begin();
    expect(await held('failed twice')).toMatchObject({ of: 'nothing given' });
    expect(step('review')).toBe('stopped');
    claude.reviews({});
    await again();
    await until('ready');
    expect(run()?.review).toEqual({ findings: [], notTried: '' });
  });

  it.each([
    ['protected', changed('package.json')],
    ['not text', { path: 'src/seed.ts', is: 'changed' } as const],
  ] as const)('stops at a file that is %s, and runs nothing of it', async (why, file) => {
    claude.reviews({ does: change(7, file), says: [REVIEWED] });
    await begin();
    await held(why);
    expect(made.box.issues.only).not.toHaveBeenCalled();
    claude.reviews({ does: WHOLE, says: [REVIEWED] });
    await again();
    await until('ready');
    expect(heardBy('review')[1]).toContain(`must stay as they were: ${file.path}`);
    // It has no tool to give up with.
    expect(heardBy('review')[1]).not.toContain('give_up');
  });
});

describe('a change that the review made too large', () => {
  const LARGE = change(9, changed('src/seed.test.ts', { added: 401 }));

  it('goes back to it once, since what was there before was good', async () => {
    claude.reviews({ does: LARGE, says: [REVIEWED] }, { does: FIXED, says: [REVIEWED] });
    putRight();
    await begin();
    await until('ready');
    expect(heardBy('review')[1]).toContain('too large');
  });

  it('stops the work the second time', async () => {
    claude.reviews({ does: LARGE, says: [REVIEWED] }, { does: LARGE, says: [REVIEWED] });
    await begin();
    await held('change too large');
    expect(heardBy('review')).toHaveLength(2);
  });

  it('goes back once also when the review had missed something else before', async () => {
    claude.reviews({}, { does: LARGE, says: [REVIEWED] }, { does: FIXED, says: [REVIEWED] });
    putRight();
    await begin();
    await until('ready');
    expect(heardBy('review')[1]).toContain('was given nothing');
    expect(heardBy('review')[2]).toContain('too large');
  });
});

describe('something serious that the review has left', () => {
  it('stops the work, and no check runs', async () => {
    claude.reviews({ does: FIXED, says: [SERIOUS] });
    await begin();
    await held('serious');
    expect(run()).toMatchObject({
      review: { findings: [{ serious: true, is: 'left' }] },
      files: FIXED.files.map(({ path }) => ({ path })),
    });
    expect(made.box.issues.only).not.toHaveBeenCalled();
    expect(heardBy('text')).toEqual([]);
  });

  it('does not stop it when it was put right, nor when what is left is small', async () => {
    const small = [found({ serious: true }), found({ is: 'left' })];
    claude.reviews({ says: [reviewed(...small)] });
    await begin();
    await until('ready');
    expect(run()?.review?.findings).toEqual(small);
  });

  it('goes back to the same session when the person wants it right', async () => {
    claude.reviews({ says: [SERIOUS] }, { does: FIXED, says: [reviewed(found())] });
    await begin();
    await held('serious');
    putRight();
    await again();
    await until('ready');
    expect(sessionsOf('review')).toHaveLength(1);
    expect(heardBy('review')[1]).toContain('The person has read what you left');
    // A new session knows nothing of it.
    expect(heardBy('review')[1]).toContain('src/seed.ts:3: Made-up fault');
    expect(run()?.review?.findings).toEqual([found()]);
  });

  it('is accepted by the person: all is still seen again, and it is in the text', async () => {
    claude.reviews({ says: [SERIOUS] });
    await begin();
    await held('serious');
    await opened.runs.accept({ run: id() });
    await until('ready');
    expect(step('last', 'test')).toBe('green');
    expect(heardBy('review')).toHaveLength(1);
    expect(run()?.pull?.body).toContain('Made-up fault');
    await expect(opened.runs.accept({ run: id() })).rejects.toThrow('moved on');
  });

  it('is not accepted for the next one that the review finds', async () => {
    claude.red[FIXED.tree] = ['lint'];
    claude.reviews({ does: FIXED, says: [SERIOUS] }, { does: WHOLE, says: [SERIOUS] });
    await begin();
    await held('serious');
    await opened.runs.accept({ run: id() });
    await hears('review', 2);
    await held('serious');
  });
});

describe('the text of the pull request', () => {
  it('is what Claude wrote, then what the program saw', async () => {
    const review = reviewed(found({ where: 'src/a.ts:1', what: 'Too slow', is: 'left' }));
    claude.reviews({ says: [review] });
    claude.writes({
      says: [
        {
          is: 'wrote',
          written: {
            ...{ title: 'Made-up title', language: 'it' },
            body: 'Cosa cambia.\n\nFixes #99, closes acme/other#3.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)',
          },
        },
      ],
    });
    await begin();
    await until('ready');
    const { title, body = '' } = run()?.pull ?? {};
    expect(title).toBe('Made-up title');
    expect(body).toMatch(/^Cosa cambia\.\n/);
    expect(body).toContain('## Come è stata provata');
    expect(body).toContain('`npm run lint`, `npm run test`');
    expect(body).toContain("Lasciato com'è, src/a.ts:1: Too slow");
    expect(body).not.toMatch(/Claude/);
    // It closes its own issue, and no other.
    expect(body.match(/(?:close|fixe)s \S*#\d+/gi)).toEqual(['Closes #12']);
    expect(body).toMatch(/\n\nCloses #12\n$/);
  });

  it('has a title by the rule of the repository, as it was when the issue began', async () => {
    opened.has({ profile: { choices: { base: 'main', names: 'conventional' } } });
    const other = { ...WROTE, written: { title: 'Another', body: 'Words', language: 'en' } };
    claude.writes({ says: [other as never] }, { says: [WROTE] });
    await begin();
    await until('ready');
    expect(heardBy('text')[0]).toContain('conventional commit');
    expect(heardBy('text')[1]).toContain('not written by the rule');
    expect(run()?.pull?.title).toBe('fix: made-up title');
  });

  it('is not ready when what it rests on became another meanwhile, also when opened again', async () => {
    claude.writes({ stays: true });
    await begin();
    await hears('text');
    opened.has({ ownChecks: ['lint'] });
    made.runs.at(-1)?.says(WROTE);
    made.runs.at(-1)?.says({ is: 'ended', how: 'done' });
    expect(await held('other now')).toMatchObject({ than: 'checks' });
    expect(opened.runs.changes({ run: id() })).toEqual(WHOLE.files);
    expect(run()?.pull).toBeUndefined();
    await opened.close();
    await open();
    expect(opened.runs.state().unreadableRun).toBeUndefined();
    expect(opened.runs.changes({ run: id() })).toEqual(WHOLE.files);
  });

  it('has the rule confirmed since, for an old one that waited with a question', async () => {
    await opened.close();
    await open();
    const asked = { ...{ title: 'Which', question: 'Which one?', why: 'Made up' }, options: [] };
    claude.gives({ says: [{ is: 'asked', asked }] });
    await begin();
    await until('question');
    await opened.close();
    const path = join(dataDir, 'run.json');
    const file = JSON.parse(readFileSync(path, 'utf8')) as { runs: Record<string, unknown>[] };
    delete file.runs[0]?.names;
    writeFileSync(path, JSON.stringify(file));
    await open();
    opened.has({ profile: { choices: { base: 'main', names: 'conventional' } } });
    const { question } = await until('question');
    claude.gives({ does: TEST }, { does: WHOLE });
    await opened.runs.answer({ run: id(), question: question.id, text: 'Made-up answer' });
    await until('ready');
    expect(heardBy('text')[0]).toContain('conventional commit');
  });

  it('changes nothing of what was seen, whatever is in its copy', async () => {
    claude.writes({ does: change(8, changed('package.json')), says: [WROTE] });
    await begin();
    await until('ready');
    expect(opened.runs.changes({ run: id() })).toEqual(WHOLE.files);
  });
});

describe.each(['review', 'text'] as const)('while Claude is at the %s', (what) => {
  const gives = (...turns: readonly Turn[]) =>
    what === 'review' ? claude.reviews(...turns) : claude.writes(...turns);

  it('can be paused, and goes on in the same session', async () => {
    gives({ stays: true });
    await begin();
    await hears(what);
    expect(step(what)).toBe('running');
    await opened.runs.pause({ run: id() });
    await held('paused');
    expect(made.there.size).toBe(0);
    expect(step(what)).toBe('stopped');
    await again();
    await until('ready');
    expect(heardBy(what)[1]).toMatch(/^You were interrupted/);
    expect(sessionsOf(what)).toHaveLength(1);
  });

  it('can be stopped, and started again from there', async () => {
    gives({ stays: true });
    await begin();
    await hears(what);
    await opened.runs.stop({ run: id() });
    await until('stopped');
    expect(made.there.size).toBe(0);
    expect(run()?.files).toHaveLength(2);
    const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
    await opened.next.mark({ seen, size: 'short', after: null });
    await opened.runs.begin({ ...ISSUE, from: 'there' });
    await until('ready');
  });

  it('ends at the limit of the plan, with no process left', async () => {
    gives({ says: [{ is: 'ended', how: 'limit', until: 9 }], stays: true });
    await begin();
    expect(await held('limit')).toEqual({ why: 'limit', until: 9 });
    expect(made.there.size).toBe(0);
    await again();
    await until('ready');
  });

  it('is signed out, and waits for the person', async () => {
    gives({ says: [{ is: 'ended', how: 'signed out' }], stays: true });
    await begin();
    await held('signed out');
    await expect(again()).rejects.toThrow('not ready');
  });

  it('has no skill: no command is sent', async () => {
    const real = made.settings.answer;
    made.settings.answer = (told, one) => {
      if (told.do === 'begin' && told.does === what) one.says({ is: 'refused', why: 'no skill' });
      else real(told, one);
    };
    await begin();
    await held('no skill');
    expect(heardBy(what)).toEqual([]);
  });

  it('has lost its session: the command is said again', async () => {
    gives({ says: [{ is: 'ended', how: 'limit' }], stays: true });
    gives({ says: [{ is: 'ended', how: 'no session' }], stays: true });
    await begin();
    await held('limit');
    await again();
    await until('ready');
    expect(heardBy(what)[2]).toBe(heardBy(what)[0]);
  });

  it('goes on after the program was closed, in the session that was there', async () => {
    gives({ stays: true });
    await begin();
    await hears(what);
    const [was] = sessionsOf(what);
    await opened.close();
    await open();
    await held('interrupted');
    expect(step(what)).toBe('stopped');
    claude.copy.is = WHOLE;
    await again();
    await until('ready');
    expect(sessionsOf(what)).toEqual([was]);
    expect(heardBy(what)[0]).toMatch(/^You were interrupted/);
  });
});

describe('what the two sessions leave', () => {
  it('stays while the file still names it, and goes once that is written', async () => {
    claude.reviews({ stays: true });
    await begin();
    await hears('review');
    const [session = ''] = sessionsOf('review');
    const path = join(dataDir, 'run.json');
    // A folder in the place of the file that is written first: the disk refuses it.
    mkdirSync(`${path}.new`);
    made.runs.at(-1)?.says(REVIEWED);
    made.runs.at(-1)?.says({ is: 'ended', how: 'done' });
    await until('ready');
    await wait(200);
    expect(readFileSync(path, 'utf8')).toContain(session);
    expect(made.box.forget).not.toHaveBeenCalled();
    rmdirSync(`${path}.new`);
    await opened.runs.throwAway({ run: id() });
    await waitFor(() => {
      expect(made.box.forget).toHaveBeenCalledWith(session);
    });
  });

  it('is deleted as soon as it is of no use, and the change stays', async () => {
    await begin();
    await until('ready');
    const ones = [...sessionsOf('review'), ...sessionsOf('text')];
    await waitFor(() => {
      expect(made.box.forget.mock.calls.flat().sort()).toEqual([...ones].sort());
    });
    expect(made.box.issues.takeAway).not.toHaveBeenCalledWith(...ones);
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).toContain(WHOLE.tree);
  });

  it('is deleted with an issue that is thrown away in the middle', async () => {
    claude.reviews({ stays: true });
    await begin();
    await hears('review');
    const [session = ''] = sessionsOf('review');
    await opened.runs.pause({ run: id() });
    await held('paused');
    const was = id();
    await opened.runs.throwAway({ run: was });
    await waitFor(() => {
      expect(made.box.forget.mock.calls.flat().sort()).toEqual([was, session].sort());
    });
  });
});

it('reviews one that was ready before there was a review, once the person wants it', async () => {
  await begin();
  await until('ready');
  const path = join(dataDir, 'run.json');
  // What the two sessions had is being deleted, and that is written too.
  await waitFor(() => {
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ gone: [] });
  });
  await opened.close();
  const file = JSON.parse(readFileSync(path, 'utf8')) as { runs: Record<string, unknown>[] };
  const [one = {}] = file.runs;
  delete one.names;
  delete one.pull;
  delete one.review;
  const isOfBefore = ({ what }: { what: string }) =>
    !['review', 'fails again', 'last', 'text'].includes(what);
  one.steps = (one.steps as { what: string }[]).filter(isOfBefore);
  writeFileSync(path, JSON.stringify(file));
  await open();
  await held('interrupted');
  expect(step('review')).toBe('waiting');
  expect(heardBy('review')).toEqual([]);
  claude.copy.is = WHOLE;
  // The person has confirmed the rule of the titles since.
  opened.has({ profile: { choices: { base: 'main', names: 'conventional' } } });
  await again();
  await until('ready');
  expect(heardBy('review')).toHaveLength(1);
  expect(heardBy('text')[0]).toContain('conventional commit');
  expect(run()?.pull).toBeDefined();
});
