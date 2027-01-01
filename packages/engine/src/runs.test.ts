import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunNow, RunTrouble } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  change,
  changed,
  ISSUE,
  onGitHub,
  openRuns,
  pretendWork,
  TEST,
  WHOLE,
  type Now,
} from './fixtures/made-up-run.ts';
import { asked } from './fixtures/made-up-idea.ts';
import { pretendBox } from './fixtures/pretend-box.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { GhFailure } from './gh.ts';
import { RUN_SKILL } from './plan.ts';
import type { Held } from './trial-box.ts';

const FIRST = `/${RUN_SKILL} /work/plan/12.PLAN.md 1.1`;
const SECOND = `/${RUN_SKILL} /work/plan/12.PLAN.md 1.2`;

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
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-runs-'));
  gh = pretendGh(onGitHub());
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await open();
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  await opened.next.mark({ seen, size: 'short', after: null });
});
afterEach(async () => {
  await opened.close();
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true });
});

const run = () => opened.runs.state().run;
const id = () => run()?.id ?? '';
const begin = () => opened.runs.begin(ISSUE);
const again = () => opened.runs.again({ run: id() });
const steps = () => run()?.steps.map(({ what, name, is }) => `${name ?? what} ${is}`);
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
const begun = () =>
  made.runs.flatMap(({ told }) => told.flatMap((one) => (one.do === 'begin' ? [one] : [])));
/** A check that ends when it is stopped, and not before. */
const stays = (name: string) => {
  const real = made.box.issues.check.getMockImplementation();
  made.box.issues.check.mockImplementation((of, one, signal) =>
    one === name
      ? new Promise<Held>((resolve) => {
          signal.addEventListener('abort', () => {
            resolve({ is: 'stopped', printed: 'half' });
          });
        })
      : (real?.(of, one, signal) ?? Promise.reject(new Error('no check'))),
  );
};

describe('an issue that is done', () => {
  it('has its test seen to fail, then its change seen to pass', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    expect(steps()).toEqual([
      ...['copy green', 'packages green', 'lint green', 'test green', 'test green', 'fails green'],
      ...['change green', 'lint green', 'test green'],
    ]);
    expect(run()).toMatchObject({
      ...{ ...ISSUE, title: 'Made-up issue', name: 'acme/made-up-shop', base: 'main' },
      ...{ commit: 'a'.repeat(40), again: false },
      files: [
        { path: 'src/seed.test.ts', is: 'changed', added: 1, removed: 1 },
        { path: 'src/seed.ts', is: 'changed', added: 1, removed: 1 },
      ],
    });
    expect(run()?.files[0]).not.toHaveProperty('lines');
    expect(opened.runs.changes({ run: id() })).toEqual(WHOLE.files);
    expect(claude.heard).toEqual([FIRST, SECOND]);
  });

  it('gives Claude its own copy with the plan, once, and keeps the files as they came first', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    const { issues, fill } = made.box;
    expect(fill).toHaveBeenCalledOnce();
    const files = fill.mock.calls[0]?.[1];
    expect(files).toMatchObject({ issue: id(), plan: { name: '12.PLAN.md' } });
    const { text } = (files as { plan: { text: string } }).plan;
    expect(text).toContain('> Made-up issue\n>\n> Made-up text');
    expect(text).toContain('`npm run lint`, `npm run test` pass');
    const order = [issues.copy, issues.keep, issues.packages, issues.check, fill];
    const places = order.map(({ mock }) => mock.invocationCallOrder[0] ?? 0);
    expect(places).toEqual([...places].sort((one, other) => one - other));
    expect(begun()).toMatchObject([
      { does: 'issue', model: 'sonnet', skill: RUN_SKILL, resume: false },
      { does: 'issue', resume: true },
    ]);
  });

  it('looks at the change with the tests as they were seen to fail', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    expect(made.box.issues.read.mock.calls.map(([, , locked]) => locked)).toEqual([
      undefined,
      TEST.tree,
    ]);
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree)).toEqual([TEST.tree, WHOLE.tree]);
  });

  it('has no process of Claude while the program tries what it did', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    const there: number[] = [];
    const put = made.box.issues.put.getMockImplementation();
    made.box.issues.put.mockImplementation((...what) => {
      there.push(made.there.size);
      return put?.(...what) ?? Promise.resolve();
    });
    await begin();
    await until('ready');
    expect(there).toEqual([0, 0]);
  });

  it('is in the journal with the fingerprint of its text, and never with the text', async () => {
    claude.gives({ stays: true });
    await begin();
    const [yes] = opened.journal.memory().decisions();
    expect(yes).toMatchObject({
      ...{
        kind: 'start issue',
        size: 'short',
        text: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
      },
      on: { repository: 7, what: 'issue', id: 12 },
    });
    expect(JSON.stringify(opened.journal.memory().decisions())).not.toContain('Made-up');
  });

  it('writes on the disk nothing that a check printed', async () => {
    claude.gives({ does: TEST }, { does: WHOLE }, { does: WHOLE });
    claude.red[WHOLE.tree] = ['lint'];
    await begin();
    await held('failed twice');
    expect(run()?.steps.at(-2)).toMatchObject({ name: 'lint', is: 'red', printed: 'lint printed' });
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).not.toContain('printed');
  });
});

describe('an issue that does not start', () => {
  const refused = async (kind: string) => {
    await expect(begin()).rejects.toMatchObject({ kind });
    expect(run()?.number).not.toBe(12);
    expect(made.box.issues.copy).not.toHaveBeenCalled();
  };

  it('goes back to triage when its text has changed', async () => {
    gh.says(onGitHub({ body: 'Another text' }));
    await refused('text changed');
    expect(opened.next.state()).toMatchObject({ next: [], changedIssues: [{ number: 12 }] });
  });

  it('is not there any more', async () => {
    gh.says(onGitHub({ open: false }));
    await refused('not open');
  });

  it.each([
    ['no checks', { ownChecks: undefined }],
    ['no test', { ownChecks: ['lint'] }],
  ])('has a repository with %s', async (kind, more) => {
    opened.has(more);
    await refused(kind);
  });

  it('is a full one', async () => {
    const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
    await opened.next.mark({ seen, size: 'full', after: null });
    await refused('full');
  });

  it('waits for the trial of a repository', async () => {
    opened.now.trial = { repository: 7, base: 'main', at: 0, is: 'running', steps: [] };
    await refused('already trying');
  });

  it('is not begun twice, nor beside another', async () => {
    claude.gives({ stays: true });
    await Promise.all([begin(), begin()]);
    expect(made.box.issues.copy.mock.calls.length).toBeLessThan(2);
    await expect(opened.runs.begin({ repository: 7, number: 13 })).rejects.toThrow('at work');
    expect(opened.runs.isAtWork()).toBe(true);
  });

  it('has GitHub that does not answer', async () => {
    gh.says(new GhFailure('no network'));
    await expect(begin()).rejects.toBeInstanceOf(GhFailure);
    expect(run()).toBeUndefined();
  });
});

describe('before Claude does anything', () => {
  it('stops when a check is not green', async () => {
    claude.red[''] = ['lint'];
    await begin();
    expect(await held('not green before')).toMatchObject({ names: ['lint'] });
    expect(steps()).toContain('test green');
    expect(made.runs).toEqual([]);
    // Once it is right there it begins from the newest files.
    claude.red[''] = [];
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(made.box.issues.takeAway).toHaveBeenCalledTimes(2);
  });

  it.each<[RunTrouble['why'], () => void]>([
    ['no packages', () => made.box.issues.packages.mockResolvedValue({ is: 'red', printed: '' })],
    ['no lockfile', () => made.box.issues.copy.mockResolvedValue('no lockfile')],
    ['not copied', () => made.box.issues.keep.mockRejectedValue(new Error('made up'))],
    ['not copied', () => made.box.issues.takeAway.mockRejectedValue(new Error('made up'))],
    ['unexpected', () => made.box.issues.check.mockResolvedValue({ is: 'unclear', printed: '' })],
    ['too large', () => gh.fetch.mockResolvedValue('too large')],
    ['github', () => gh.fetch.mockRejectedValue(new GhFailure('no network'))],
  ])('stops for: %s', async (why, arrange) => {
    arrange();
    await begin();
    await held(why);
    expect(made.runs).toEqual([]);
  });
});

describe('what the program sees of the test', () => {
  it.each([
    ['nothing changed', change(0)],
    ['not only tests', WHOLE],
    ['not only tests', change(3, changed('src/old.test.ts', { is: 'deleted' }))],
    ['test passes', change(4, changed('src/seed.test.ts'))],
  ])('goes back to Claude once: %s', async (of, does) => {
    claude.gives({ does }, { does }, { does: TEST }, { does: WHOLE });
    await begin();
    expect(await held('failed twice')).toMatchObject({ of });
    expect(claude.heard[0]).toBe(FIRST);
    expect(claude.heard[1]).toMatch(/^(?:The program|Task 1\.1)/);
    expect(claude.heard).toHaveLength(2);
    expect(run()?.again).toBe(true);
    // The person can ask for it again.
    await again();
    await until('ready');
    expect(run()?.again).toBe(false);
  });

  it('is not seen to fail by a check that has no end', async () => {
    claude.gives({ does: TEST });
    let is: Held['is'] = 'too long';
    made.box.issues.put.mockImplementation(() => {
      made.box.issues.check.mockResolvedValue({ is, printed: '' });
      return Promise.resolve();
    });
    await begin();
    await held('too long');
    is = 'unclear';
    await again();
    await held('unexpected');
  });
});

describe('what the program sees of the change', () => {
  it('goes back to Claude once, with what the checks printed', async () => {
    const wrong = change(5, changed('src/seed.ts'));
    claude.red[wrong.tree] = ['lint', 'test'];
    claude.gives({ does: TEST }, { does: wrong }, { does: WHOLE });
    await begin();
    await until('ready');
    expect(claude.heard[2]).toContain('not green: lint, test');
    expect(claude.heard[2]).toContain('$ npm run test\ntest printed');
  });

  it('is nothing when only the tests are there', async () => {
    claude.gives({ does: TEST }, { does: TEST }, { does: TEST });
    await begin();
    expect(await held('failed twice')).toMatchObject({ of: 'nothing changed' });
  });

  it('stops at a file that it must not touch, and asks to have it back', async () => {
    const wrong = change(6, changed('src/seed.ts'), changed('package.json'));
    claude.gives({ does: TEST }, { does: wrong }, { does: WHOLE });
    await begin();
    expect(await held('protected')).toMatchObject({ files: ['package.json'] });
    expect(run()?.files).toHaveLength(2);
    await again();
    await until('ready');
    expect(claude.heard[2]).toContain('must stay as they were: package.json');
  });

  it('stops for good when it is too large', async () => {
    claude.gives({ does: change(7, changed('src/seed.test.ts', { added: 900 })) });
    await begin();
    await held('change too large');
    await expect(again()).rejects.toThrow('moved on');
  });

  it('is not known when it cannot be read', async () => {
    made.box.issues.read.mockRejectedValue(new Error('made up'));
    claude.gives({ does: TEST });
    await begin();
    await held('unexpected');
  });
});

describe('what Claude says', () => {
  it('asks the person, and goes on in the same session with the answer', async () => {
    claude.gives({ says: [{ is: 'asked', asked }] }, { does: TEST }, { does: WHOLE });
    await begin();
    const { question } = await until('question');
    expect(question).toMatchObject(asked);
    expect(steps()).toContain('test waiting');
    const answer = { run: id(), question: question.id, text: '/all' };
    const wrong = opened.runs.answer({ ...answer, question: id() });
    await expect(wrong).rejects.toThrow('moved on');
    await opened.runs.answer(answer);
    await until('ready');
    expect(claude.heard[1]).toBe(
      'You asked:\n\nWho sees it?\n\nThe person answers:\n\n/all\n\nGo on with the same task.',
    );
    expect(new Set(made.runs.map(({ what }) => what.session))).toEqual(new Set([id()]));
    await expect(opened.runs.answer(answer)).rejects.toThrow('moved on');
  });

  it.each([
    ['no test', false],
    ['larger', false],
    ['blocked', true],
  ] as const)('gives up: %s', async (why, goesOn) => {
    const gaveUp = { why, words: 'Made-up words' };
    claude.gives({ says: [{ is: 'gave up', gaveUp }] }, { does: TEST }, { does: WHOLE });
    await begin();
    expect(await held('gave up')).toEqual({ why: 'gave up', gaveUp });
    if (!goesOn) {
      await expect(again()).rejects.toThrow('moved on');
      return;
    }
    await again();
    await until('ready');
    expect(claude.heard[1]).toContain('The person has read why you stopped');
  });

  it('ends at the limit of the plan, and goes on from there', async () => {
    claude.gives(
      { says: [{ is: 'ended', how: 'limit', until: 9 }], stays: true },
      ...[{ does: TEST }, { does: WHOLE }],
    );
    await begin();
    expect(await held('limit')).toEqual({ why: 'limit', until: 9 });
    await again();
    await until('ready');
    expect(claude.heard[1]).toMatch(/^You were interrupted/);
    expect(claude.heard[1]).toContain(FIRST);
  });

  it('is signed out: nothing goes on until it is signed in', async () => {
    claude.gives({ says: [{ is: 'ended', how: 'signed out' }], stays: true });
    await begin();
    await held('signed out');
    await expect(again()).rejects.toThrow('not ready');
  });

  it('has lost its session: what it did stays, and the task is said again', async () => {
    claude.gives(
      { says: [{ is: 'asked', asked }] },
      { says: [{ is: 'ended', how: 'no session' }], stays: true },
      ...[{ does: TEST }, { does: WHOLE }],
    );
    await begin();
    const { question } = await until('question');
    await opened.runs.answer({ run: id(), question: question.id, text: 'All' });
    await until('ready');
    expect(claude.heard[2]).toMatch(new RegExp(`^${FIRST}\n\nYou asked:`));
    expect(made.box.fill).toHaveBeenCalledOnce();
    expect(begun().map((one) => one.resume)).toContain(false);
  });

  it('has no skill: no command is sent', async () => {
    made.settings.answer = ({ do: what }, one) => {
      if (what === 'begin') one.says({ is: 'refused', why: 'no skill' });
    };
    await begin();
    await held('no skill');
    expect(claude.heard).toEqual([]);
  });

  it('has a container that ends by itself', async () => {
    claude.gives({ stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    made.runs[0]?.ends();
    await held('unexpected');
  });
});

describe('a stop', () => {
  it('ends Claude, and shows what was done', async () => {
    claude.gives({ does: TEST, stays: true }, { does: TEST }, { does: WHOLE });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.stop({ run: id() });
    expect(run()?.now.is).toBe('stopping');
    await held('stopped');
    expect(made.there.size).toBe(0);
    expect(steps()).toContain('test stopped');
    expect(run()?.files).toHaveLength(1);
    await again();
    await until('ready');
    expect(claude.heard[1]).toMatch(/^You were interrupted/);
  });

  it.each([
    ['before', 'lint stopped'],
    ['after', 'test stopped'],
  ])('ends a check %s the change', async (when, step) => {
    claude.gives({ does: TEST }, { does: WHOLE });
    if (when === 'before') stays('lint');
    else {
      made.box.issues.put.mockImplementationOnce(() => Promise.resolve());
      claude.red[''] = [];
      made.box.issues.read.mockImplementationOnce(() => {
        stays('test');
        return Promise.resolve(TEST);
      });
    }
    await begin();
    await waitFor(() => {
      expect(
        run()?.steps.some(({ is, what }) => is === 'running' && /before|fails/.test(what)),
      ).toBe(true);
      expect(made.box.issues.check).toHaveBeenLastCalledWith(
        ...[id(), when === 'before' ? 'lint' : 'test', expect.anything()],
      );
    });
    await opened.runs.stop({ run: id() });
    await held('stopped');
    expect(steps()).toContain(when === 'before' ? step : 'fails stopped');
  });

  it('leaves no check of before out when it goes on', async () => {
    const real = made.box.issues.check.getMockImplementation();
    stays('lint');
    await begin();
    await waitFor(() => {
      expect(made.box.issues.check).toHaveBeenCalled();
    });
    await opened.runs.stop({ run: id() });
    await held('stopped');
    expect(claude.heard).toEqual([]);
    made.box.issues.check.mockImplementation(real as never);
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(steps()?.filter((step) => !step.endsWith(' green'))).toEqual([]);
  });

  it('is a stop also among the packages', async () => {
    made.box.issues.packages.mockImplementationOnce(
      (_, signal) =>
        new Promise<Held>((resolve) => {
          signal.addEventListener('abort', () => {
            resolve({ is: 'stopped', printed: '' });
          });
        }),
    );
    await begin();
    await waitFor(() => {
      expect(made.box.issues.packages).toHaveBeenCalled();
    });
    await opened.runs.stop({ run: id() });
    await held('stopped');
  });

  it('is at once while another session has the place', async () => {
    const place = Promise.withResolvers<string>();
    const other = opened.sessions.turn({
      ...{ repository: 7, session: '00000000-0000-4000-8000-000000000009', model: 'made-up' },
      ...{ skill: 'made-up', text: 'made-up', files: () => Promise.resolve(Buffer.from('x')) },
      material: () => place.promise,
    });
    await begin();
    await until('waiting');
    expect(steps()).toContain('test waiting');
    await opened.runs.stop({ run: id() });
    await held('stopped');
    claude.gives({}, { does: TEST }, { does: WHOLE });
    place.resolve('');
    await other;
    await again();
    await until('ready');
  });

  it('comes with the end of its repository', async () => {
    stays('lint');
    await begin();
    opened.runs.drop(8);
    expect(run()?.now.is).toBe('at work');
    opened.runs.drop(7);
    await held('stopped');
    opened.now.repositories = [];
    await expect(again()).rejects.toThrow('not listed');
  });

  it('does nothing when nothing goes on', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    await opened.runs.stop({ run: id() });
    expect(run()?.now).toEqual({ is: 'ready' });
    await expect(again()).rejects.toThrow('moved on');
  });
});

describe('its repository', () => {
  const GONE = [
    ['not listed', []],
    ['to confirm', [{ id: 7, name: 'acme/made-up-shop', changes: [{}] }]],
  ] as const;

  it.each(GONE)('is looked at again when the place of Claude is free: %s', async (why, now) => {
    const place = Promise.withResolvers<string>();
    const other = opened.sessions.turn({
      ...{ repository: 7, session: '00000000-0000-4000-8000-000000000009', model: 'made-up' },
      ...{ skill: 'made-up', text: 'made-up', files: () => Promise.resolve(Buffer.from('x')) },
      material: () => place.promise,
    });
    await begin();
    await until('waiting');
    opened.now.repositories = now as never;
    claude.gives({});
    place.resolve('');
    await other;
    await held(why);
    expect(claude.heard).toEqual(['made-up']);
  });

  it.each(GONE)('is looked at again before anything is said to Claude: %s', async (why, now) => {
    const real = made.box.fill.getMockImplementation();
    made.box.fill.mockImplementation((...what) => {
      opened.now.repositories = now as never;
      return real?.(...what) ?? Promise.resolve(true);
    });
    await begin();
    await held(why);
    expect(claude.heard).toEqual([]);
  });

  it.each([
    ['not listed', []],
    ['to confirm', [{ id: 7, name: 'acme/made-up-shop', changes: [{}] }]],
  ] as const)('stops it when it is %s', async (why, now) => {
    claude.gives({ does: TEST });
    made.box.issues.read.mockImplementation(() => {
      opened.now.repositories = now as never;
      return Promise.resolve(TEST);
    });
    const real = made.box.issues.put.getMockImplementation();
    made.box.issues.put.mockImplementation((...what) => real?.(...what) ?? Promise.resolve());
    await begin();
    await held(why);
  });
});

describe('what is thrown away', () => {
  it('leaves nothing on the computer, and goes back to triage', async () => {
    claude.red[''] = ['lint'];
    await begin();
    await held('not green before');
    const was = id();
    made.box.issues.takeAway.mockRejectedValueOnce(new Error('made up'));
    await opened.runs.throwAway({ run: was });
    expect(run()).toBeUndefined();
    expect(opened.next.state()).toMatchObject({ next: [], changedIssues: [] });
    await waitFor(() => {
      expect(made.box.forget).toHaveBeenLastCalledWith(was);
      expect(made.box.issues.takeAway).toHaveBeenLastCalledWith(was);
      expect(JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8'))).toEqual({
        ...{ version: 1, run: null, gone: [] },
      });
    });
    await opened.runs.throwAway({ run: was });
  });

  it('is not one that is at work', async () => {
    claude.gives({ stays: true });
    await begin();
    await expect(opened.runs.throwAway({ run: id() })).rejects.toThrow('moved on');
    expect(() => opened.runs.changes({ run: 'another' })).toThrow('moved on');
  });
});

describe('the next start of the program', () => {
  const reopen = async () => {
    await opened.close();
    await open();
  };

  it('says that it was interrupted, does nothing by itself, and goes on when it is asked', async () => {
    claude.gives({ does: TEST }, { does: TEST, stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(2);
    });
    const was = id();
    await opened.close();
    made = pretendBox();
    claude = pretendWork(made);
    made.box.issues.left.mockResolvedValue([was, 'left']);
    opened = await openRuns({ dataDir, made, gh });
    await opened.sessions.look();
    await held('interrupted');
    expect(steps()).toContain('change stopped');
    expect(steps()).toContain('fails green');
    await waitFor(() => {
      expect(made.box.issues.takeAway.mock.calls).toEqual([['left']]);
    });
    expect(made.runs).toEqual([]);
    claude.gives({ does: WHOLE });
    await again();
    await until('ready');
    expect(id()).toBe(was);
    expect(made.box.fill).not.toHaveBeenCalled();
    expect(made.box.issues.packages).not.toHaveBeenCalled();
    expect(claude.heard).toEqual([expect.stringMatching(/^You were interrupted[^]*1\.2$/)]);
  });

  it('leaves a file that cannot be read as it is', async () => {
    writeFileSync(join(dataDir, 'run.json'), '{"version":9}');
    await reopen();
    expect(opened.runs.state()).toEqual({ unreadableRun: join(dataDir, 'run.json') });
    await expect(begin()).rejects.toThrow('unreadable');
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).toBe('{"version":9}');
  });
});
