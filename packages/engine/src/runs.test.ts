import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import type { Given } from '../container/copies.ts';
import { asked } from './fixtures/made-up-idea.ts';
import { issueReply, repository } from './fixtures/made-up-github.ts';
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
/** Of the two tasks alone: the review and the text have sessions of their own. */
const ofClaude = <Call extends readonly [string, ...unknown[]]>(calls: readonly Call[]) =>
  calls.filter(([session]) => session === id());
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
      ...['change green', 'lint green', 'test green', 'base not run', 'solve not run'],
      ...['review green', 'fails again not run', 'lint green', 'test green', 'text green'],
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
    expect(ofClaude(fill.mock.calls)).toHaveLength(1);
    const files = fill.mock.calls[0]?.[1];
    expect(files).toMatchObject({ issue: id(), plan: [{ name: '12.PLAN.md' }] });
    const text = (files as Given).plan[0]?.text;
    expect(text).toContain('> Made-up issue\n>\n> Made-up text');
    expect(text).toContain('`npm run lint`, `npm run test` pass');
    // The packages too, before any check can change them.
    const { copy, keep, packages, keepPackages, check } = issues;
    const order = [copy, keep, packages, keepPackages, check, fill];
    const places = order.map(({ mock }) => mock.invocationCallOrder[0] ?? 0);
    expect(places).toEqual([...places].sort((one, other) => one - other));
    expect(begun()).toMatchObject([
      { does: 'issue', model: 'sonnet', skill: RUN_SKILL, resume: false },
      { does: 'issue', resume: true },
      { does: 'review', model: 'opus', skill: 'self-review', resume: false },
      { does: 'text', model: 'sonnet', skill: 'handover', resume: false },
    ]);
  });

  it('looks at the change with the tests as they were seen to fail', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    expect(made.box.issues.read.mock.calls.slice(0, 2).map(([, , locked]) => locked)).toEqual([
      undefined,
      TEST.tree,
    ]);
    expect(made.box.issues.put.mock.calls.map(([, tree]) => tree)).toEqual([
      ...[TEST.tree, WHOLE.tree, WHOLE.tree],
    ]);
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
    expect(there).toEqual([0, 0, 0]);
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
    expect(run()?.steps.find(({ is }) => is === 'red')).toMatchObject({
      ...{ what: 'after', name: 'lint', printed: 'lint printed' },
    });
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
    expect(made.box.issues.takeAway.mock.calls.filter(([one]) => one === id())).toHaveLength(2);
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

  it('stops at a file whose lines cannot be read, and asks to have it back', async () => {
    const hidden = { path: 'src/seed.ts', is: 'changed' } as const;
    claude.gives({ does: TEST }, { does: change(6, hidden) }, { does: WHOLE });
    await begin();
    expect(await held('not text')).toMatchObject({ files: ['src/seed.ts'] });
    await again();
    await until('ready');
    expect(claude.heard[2]).toContain('must stay as they were: src/seed.ts');
  });

  it('is not known when it cannot be read', async () => {
    made.box.issues.read.mockRejectedValue(new Error('made up'));
    claude.gives({ does: TEST });
    await begin();
    await held('unexpected');
    expect(run()).toMatchObject({ files: [], isOld: true });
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
    const sessions = made.runs.slice(0, 3).map(({ what }) => what.session);
    expect(new Set(sessions)).toEqual(new Set([id()]));
    await expect(opened.runs.answer(answer)).rejects.toThrow('moved on');
  });

  it('asks after it has changed something, and the person sees what', async () => {
    claude.gives({ does: TEST, says: [{ is: 'asked', asked }] });
    await begin();
    await until('question');
    expect(run()?.files).toMatchObject([{ path: 'src/seed.test.ts' }]);
    expect(run()?.isOld).toBeUndefined();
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
    expect(ofClaude(made.box.fill.mock.calls)).toHaveLength(1);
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

describe('a pause', () => {
  it('ends Claude, and shows what was done', async () => {
    claude.gives({ does: TEST, stays: true }, { does: TEST }, { does: WHOLE });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    expect(run()?.now.is).toBe('pausing');
    await held('paused');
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
    await opened.runs.pause({ run: id() });
    await held('paused');
    expect(steps()).toContain(when === 'before' ? step : 'fails stopped');
  });

  it('leaves no check of before out when it goes on', async () => {
    const real = made.box.issues.check.getMockImplementation();
    stays('lint');
    await begin();
    await waitFor(() => {
      expect(made.box.issues.check).toHaveBeenCalled();
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    expect(claude.heard).toEqual([]);
    made.box.issues.check.mockImplementation(real as never);
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(steps()?.filter((step) => !step.endsWith(' green'))).toEqual([
      ...['base not run', 'solve not run', 'fails again not run'],
    ]);
  });

  it('is a pause also among the packages', async () => {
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
    await opened.runs.pause({ run: id() });
    await held('paused');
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
    await opened.runs.pause({ run: id() });
    await held('paused');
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
    await held('paused');
    opened.now.repositories = [];
    await expect(again()).rejects.toThrow('not listed');
  });

  it('does nothing when nothing goes on', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    await opened.runs.pause({ run: id() });
    expect(run()?.now).toEqual({ is: 'ready' });
    await expect(again()).rejects.toThrow('moved on');
  });
});

describe('its repository', () => {
  const UNCONFIRMED = {
    ...{ id: 7, name: 'acme/made-up-shop', ownChecks: ['lint', 'test'] },
    profile: { choices: { base: 'main' } },
  };
  const GONE = [
    ['not listed', []],
    ['to confirm', [{ ...UNCONFIRMED, changes: [{}] }]],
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
    ['to confirm', [{ ...UNCONFIRMED, changes: [{}] }]],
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

describe('what an issue rests on', () => {
  const toOther = async () => {
    gh.says(onGitHub({ body: 'Another text' }));
    await opened.next.read({ id: 7, nodeId: 'R_7' }, 12);
  };
  const OTHERS: [string, () => unknown][] = [
    ['text', toOther],
    ['base', () => opened.has({ profile: { choices: { base: 'develop', names: 'free' } } })],
    ['checks', () => opened.has({ ownChecks: ['test'] })],
  ];

  it.each(OTHERS)('is another when it is resumed: %s', async (than, arrange) => {
    claude.gives({ does: TEST, stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    await arrange();
    await again();
    expect(await held('other now')).toEqual({ why: 'other now', than });
    expect(claude.heard).toHaveLength(1);
    await expect(again()).rejects.toThrow('moved on');
  });

  it('is another when the person answers', async () => {
    claude.gives({ says: [{ is: 'asked', asked }] });
    await begin();
    const { question } = await until('question');
    await toOther();
    await opened.runs.answer({ run: id(), question: question.id, text: 'All' });
    await held('other now');
    expect(claude.heard).toHaveLength(1);
  });

  it.each(OTHERS)(
    'is another while the last checks run: it is not ready: %s',
    async (than, arrange) => {
      claude.gives({ does: TEST }, { does: WHOLE });
      const real = made.box.issues.check.getMockImplementation();
      made.box.issues.check.mockImplementation(async (...what) => {
        if (claude.heard.length === 2) await arrange();
        return real?.(...what) ?? { is: 'green', printed: '' };
      });
      await begin();
      expect(await held('other now')).toMatchObject({ than });
    },
  );

  it('is said as soon as it is known, also of one that was ready', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    await toOther();
    expect(run()?.now).toEqual({ is: 'held', trouble: { why: 'other now', than: 'text' } });
    await expect(again()).rejects.toThrow('moved on');
  });

  it('can go on again from there once it is as it was', async () => {
    claude.gives({ does: TEST, stays: true }, { does: TEST }, { does: WHOLE });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
    opened.has({ ownChecks: ['test'] });
    await again();
    await held('other now');
    await opened.runs.stop({ run: id() });
    opened.has({});
    await mark(12);
    expect(run()?.now).toEqual({ is: 'stopped' });
    await opened.runs.begin({ ...ISSUE, from: 'there' });
    await until('ready');
  });

  it('is taken as it is now when nothing was changed yet', async () => {
    claude.red[''] = ['lint'];
    await begin();
    await held('not green before');
    opened.has({ ownChecks: ['test'], profile: { choices: { base: 'develop', names: 'free' } } });
    gh.says({
      ...onGitHub(),
      ...repository({ id: 7, name: 'acme/made-up-shop', branches: { main: {}, develop: {} } }),
    });
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(run()?.base).toBe('develop');
    expect(steps()).not.toContain('lint green');
  });
});

/** A second issue, in "next" too. */
const OTHER = { repository: 7, number: 13 };
const mark = async (number: number) => {
  const { seen } = await opened.next.read({ id: 7, nodeId: 'R_7' }, number);
  await opened.next.mark({ seen, size: 'short', after: null });
};
const markOther = async () => {
  gh.says({ ...onGitHub(), ...issueReply(7, 13, { title: 'Another issue' }) });
  await mark(13);
};
const nowOf = (number: number) =>
  opened.runs.state().runs.find((one) => one.number === number)?.now.is;
const isNow = (number: number, is: RunNow['is']) =>
  waitFor(() => {
    expect(nowOf(number)).toBe(is);
  });

describe('the one place at work', () => {
  const pausedAtTest = async () => {
    claude.gives({ does: TEST, stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.pause({ run: id() });
    await held('paused');
  };

  it('is free for another issue once one is paused, which goes on when the place is free', async () => {
    await pausedAtTest();
    await markOther();
    claude.gives({ stays: true });
    await opened.runs.begin(OTHER);
    await waitFor(() => {
      expect(claude.heard).toHaveLength(2);
    });
    await Promise.all([again(), again()]);
    await isNow(12, 'waiting');
    expect(nowOf(13)).toBe('at work');
    expect(claude.heard).toHaveLength(2);
    claude.gives({ does: TEST }, { does: WHOLE });
    const other = opened.runs.state().runs[1]?.id ?? '';
    await opened.runs.pause({ run: other });
    await isNow(12, 'ready');
    expect(nowOf(13)).toBe('held');
    expect(claude.heard).toHaveLength(4);
  });

  it('is not waited for any more by one that is paused again', async () => {
    await pausedAtTest();
    await markOther();
    claude.gives({ stays: true });
    await opened.runs.begin(OTHER);
    await again();
    await isNow(12, 'waiting');
    await opened.runs.pause({ run: id() });
    await held('paused');
    await opened.runs.pause({ run: opened.runs.state().runs[1]?.id ?? '' });
    await isNow(13, 'held');
    expect(opened.runs.isAtWork()).toBe(false);
    expect(nowOf(12)).toBe('held');
  });

  it('is not held by a question, and its answer is kept until there is a place', async () => {
    claude.gives({ says: [{ is: 'asked', asked }] });
    await begin();
    const { question } = await until('question');
    await markOther();
    claude.gives({ stays: true });
    await opened.runs.begin(OTHER);
    await waitFor(() => {
      expect(claude.heard).toHaveLength(2);
    });
    await opened.runs.answer({ run: id(), question: question.id, text: 'All' });
    await isNow(12, 'waiting');
    claude.gives({ does: TEST }, { does: WHOLE });
    await opened.runs.pause({ run: opened.runs.state().runs[1]?.id ?? '' });
    await isNow(12, 'ready');
    expect(claude.heard.filter((text) => text.includes('The person answers'))).toHaveLength(1);
  });

  it('never gives to one issue what the checks of another printed', async () => {
    const wrong = change(5, changed('src/seed.ts'));
    claude.red[wrong.tree] = ['lint'];
    claude.gives({ does: TEST }, { does: wrong }, { does: wrong });
    await begin();
    await held('failed twice');
    claude.red[wrong.tree] = [];
    await markOther();
    claude.gives({ does: TEST }, { does: WHOLE });
    await opened.runs.begin(OTHER);
    await isNow(13, 'ready');
    expect(claude.heard.slice(3).join()).not.toContain('printed');
    claude.gives({ does: WHOLE });
    await again();
    await isNow(12, 'ready');
    expect(claude.heard[5]).toContain('lint printed');
  });
});

describe('a stop', () => {
  /** Stopped while Claude writes the test, which is there already. */
  const stopped = async () => {
    claude.gives({ does: TEST, stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await opened.runs.stop({ run: id() });
    await until('stopped');
    await waitFor(() => {
      expect(opened.next.state().next).toEqual([]);
    });
  };

  it('sends the issue back to triage, and what was done stays on the computer', async () => {
    const cleared = made.box.issues.takeAway.mock.calls.length;
    await stopped();
    expect(made.there.size).toBe(0);
    expect(run()?.files).toHaveLength(1);
    expect(opened.runs.changes({ run: id() })).toEqual(TEST.files);
    // Once, before the copy was made.
    expect(made.box.issues.takeAway.mock.calls.length).toBe(cleared + 1);
    expect(made.box.forget).not.toHaveBeenCalled();
    // It does not go on by itself, nor from its own page.
    await expect(again()).rejects.toThrow('moved on');
    await expect(begin()).rejects.toThrow('text changed');
  });

  it('is said while its processes end', async () => {
    claude.gives({ stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    const stopping = opened.runs.stop({ run: id() });
    await waitFor(() => {
      expect(['stopping', 'stopped']).toContain(run()?.now.is);
    });
    await stopping;
    await until('stopped');
  });

  it('is also of one that is paused, or that waits for the place', async () => {
    claude.gives({ stays: true });
    await begin();
    await opened.runs.pause({ run: id() });
    await held('paused');
    await markOther();
    claude.gives({ stays: true });
    await opened.runs.begin(OTHER);
    await again();
    await isNow(12, 'waiting');
    await opened.runs.stop({ run: id() });
    await opened.runs.stop({ run: id() });
    await until('stopped');
    expect(opened.next.state().next).toMatchObject([{ number: 13 }]);
    await opened.runs.pause({ run: opened.runs.state().runs[1]?.id ?? '' });
    await isNow(13, 'held');
    expect(nowOf(12)).toBe('stopped');
  });

  it('asks where to start from when the person starts the issue again', async () => {
    await stopped();
    await mark(12);
    await expect(begin()).rejects.toThrow('has work');
    expect(run()?.now).toEqual({ is: 'stopped' });
    const was = id();
    claude.gives({ does: TEST }, { does: WHOLE });
    await opened.runs.begin({ ...ISSUE, from: 'there' });
    await until('ready');
    expect(id()).toBe(was);
    expect(ofClaude(made.box.fill.mock.calls)).toHaveLength(1);
    expect(claude.heard[1]).toMatch(/^You were interrupted/);
    expect(opened.journal.memory().decisions()).toHaveLength(2);
  });

  it('is deleted only by a new beginning', async () => {
    await stopped();
    await mark(12);
    const was = id();
    claude.gives({ does: TEST }, { does: WHOLE });
    await opened.runs.begin({ ...ISSUE, from: 'zero' });
    await until('ready');
    expect(opened.runs.state().runs).toHaveLength(1);
    expect(id()).not.toBe(was);
    await waitFor(() => {
      expect(made.box.forget).toHaveBeenCalledWith(was);
      expect(made.box.issues.takeAway).toHaveBeenCalledWith(was);
    });
  });

  it.each<[string, () => unknown]>([
    [
      'text',
      () => {
        gh.says(onGitHub({ body: 'Another text' }));
      },
    ],
    ['base', () => opened.has({ profile: { choices: { base: 'develop', names: 'free' } } })],
    ['checks', () => opened.has({ ownChecks: ['test'] })],
  ])('cannot go on from there with another: %s', async (of, arrange) => {
    await stopped();
    arrange();
    await mark(12);
    expect(run()?.now).toEqual({ is: 'stopped', cannot: of });
    const there = opened.runs.begin({ ...ISSUE, from: 'there' });
    await expect(there).rejects.toThrow('moved on');
    expect(run()?.files).toHaveLength(1);
  });

  it('cannot go on from what could not go on before', async () => {
    claude.gives({ does: change(7, changed('src/seed.test.ts', { added: 900 })) });
    await begin();
    await held('change too large');
    await opened.runs.stop({ run: id() });
    expect(run()?.now).toEqual({ is: 'stopped', cannot: 'trouble' });
  });

  it('goes back to what was ready', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    await opened.runs.stop({ run: id() });
    await until('stopped');
    await mark(12);
    await opened.runs.begin({ ...ISSUE, from: 'there' });
    await until('ready');
    expect(claude.heard).toHaveLength(2);
  });

  it('is brought to its end by the next start, when the program was killed in the middle', async () => {
    await stopped();
    await mark(12);
    await opened.close();
    const path = join(dataDir, 'run.json');
    const cut = readFileSync(path, 'utf8').replace('"stopped":"kept"', '"stopped":"leaving"');
    expect(cut).toContain('leaving');
    writeFileSync(path, cut);
    await open();
    await waitFor(() => {
      expect(opened.next.state().next).toEqual([]);
      expect(readFileSync(path, 'utf8')).toContain('"stopped":"kept"');
    });
    expect(run()?.now.is).toBe('stopped');
    expect(made.box.issues.takeAway).not.toHaveBeenCalled();
  });

  it('ends also when it cannot be written, and is then a pause', async () => {
    claude.gives({ stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    rmSync(join(dataDir, 'run.json'));
    mkdirSync(join(dataDir, 'run.json'));
    await expect(opened.runs.stop({ run: id() })).rejects.toThrow('not saved');
    await held('paused');
    expect(opened.next.state().next).toHaveLength(1);
  });

  it('answers at once, and its issue leaves as soon as that can be written', async () => {
    claude.gives({ does: TEST }, { does: WHOLE });
    await begin();
    await until('ready');
    let isWritten = false;
    const real = opened.next.toTriage;
    vi.spyOn(opened.next, 'toTriage').mockImplementation((what) =>
      isWritten ? real(what) : Promise.reject(new Error('made up')),
    );
    await opened.runs.stop({ run: id() });
    expect(run()?.now.is).toBe('stopped');
    expect(opened.next.state().next).toHaveLength(1);
    await expect(begin()).rejects.toThrow('moved on');
    isWritten = true;
    await waitFor(() => {
      expect(opened.next.state().next).toEqual([]);
    });
  });

  it('can be thrown away, and the issue stays where the person put it', async () => {
    await stopped();
    await mark(12);
    const was = id();
    await opened.runs.throwAway({ run: was });
    expect(run()).toBeUndefined();
    expect(opened.next.state().next).toHaveLength(1);
    await waitFor(() => {
      expect(made.box.forget).toHaveBeenCalledWith(was);
    });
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
        ...{ version: 1, runs: [], gone: [] },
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

describe('the time of a work', () => {
  const pass = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const inFile = () =>
    JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8')) as { runs: { spent?: number }[] };
  const reopen = async () => {
    await opened.close();
    await waitFor(() => {
      expect(opened.runs.isAtWork()).toBe(false);
    });
    made = pretendBox();
    claude = pretendWork(made);
    opened = await openRuns({ dataDir, made, gh });
    await opened.sessions.look();
  };
  /** At the test, for so long, and nothing ends it. */
  const atTest = async (ms: number) => {
    claude.gives({ does: TEST, stays: true });
    await begin();
    await waitFor(() => {
      expect(claude.heard).toHaveLength(1);
    });
    await pass(ms);
  };

  it('has that of a step each time that it was done', async () => {
    const real = made.box.issues.check.getMockImplementation();
    made.box.issues.check.mockImplementation(async (...of) => {
      await pass(30);
      return real?.(...of) ?? Promise.reject(new Error('no check'));
    });
    // The first change is not good: the checks of after it run twice.
    claude.red['3'.repeat(40)] = ['test'];
    const wrong = { ...WHOLE, tree: '3'.repeat(40) };
    claude.gives({ does: TEST }, { does: wrong }, { does: WHOLE });
    await begin();
    await until('ready');
    const shown = (run()?.steps ?? []).reduce((all, { ms = 0 }) => all + ms, 0);
    expect(run()?.spent).toBeGreaterThanOrEqual(shown + 50);
    expect(inFile().runs[0]?.spent).toBe(run()?.spent);
  });

  it('goes on while something runs', async () => {
    await atTest(0);
    const before = run()?.spent ?? NaN;
    await pass(40);
    expect(run()?.spent).toBeGreaterThanOrEqual(before + 30);
  });

  it('is not that of a pause, nor that in which the program was closed', async () => {
    await atTest(60);
    await opened.runs.pause({ run: id() });
    await held('paused');
    const { spent = NaN } = run() ?? {};
    expect(spent).toBeGreaterThanOrEqual(50);
    await pass(40);
    expect(run()?.spent).toBe(spent);
    await reopen();
    expect(run()?.spent).toBe(spent);
  });

  it('is not that in which a question waits', async () => {
    claude.gives({ says: [{ is: 'asked', asked }] });
    await begin();
    await until('question');
    const { spent } = run() ?? {};
    expect(spent).toBeTypeOf('number');
    await pass(40);
    expect(run()?.spent).toBe(spent);
  });

  it('has that of before the program was closed in the middle of a step', async () => {
    await atTest(60);
    await reopen();
    await held('interrupted');
    const { spent = NaN } = run() ?? {};
    expect(spent).toBeGreaterThanOrEqual(50);
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(run()?.spent).toBeGreaterThanOrEqual(spent);
  });

  it('is not known once the program was killed in the middle of a step', async () => {
    await atTest(0);
    const left = readFileSync(join(dataDir, 'run.json'));
    await opened.close();
    writeFileSync(join(dataDir, 'run.json'), left);
    await reopen();
    await held('interrupted');
    expect(run()).not.toHaveProperty('spent');
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(run()).not.toHaveProperty('spent');
  });

  it('is not known of one that an older version has begun', async () => {
    await atTest(0);
    await opened.runs.pause({ run: id() });
    await held('paused');
    const content = inFile();
    delete content.runs[0]?.spent;
    await opened.close();
    writeFileSync(join(dataDir, 'run.json'), JSON.stringify(content));
    await reopen();
    claude.gives({ does: TEST }, { does: WHOLE });
    await again();
    await until('ready');
    expect(run()).not.toHaveProperty('spent');
  });
});

describe('the next start of the program', () => {
  const ISSUE_LEFT = '00000000-0000-4000-8000-000000000007';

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
    made.box.issues.left.mockResolvedValue([was, ISSUE_LEFT]);
    opened = await openRuns({ dataDir, made, gh });
    await opened.sessions.look();
    await held('interrupted');
    expect(steps()).toContain('change stopped');
    // Claude was at work after the last look.
    expect(run()?.isOld).toBe(true);
    expect(steps()).toContain('fails green');
    await waitFor(() => {
      expect(made.box.issues.takeAway.mock.calls).toEqual([[ISSUE_LEFT]]);
      // The copies of Claude too, by how their names begin: nobody else can reach them.
      expect(made.box.forgetAll.mock.calls).toEqual([[ISSUE_LEFT.slice(0, 24)]]);
    });
    expect(run()?.isOld).toBe(true);
    expect(made.runs).toEqual([]);
    claude.gives({ does: WHOLE });
    await again();
    await until('ready');
    expect(id()).toBe(was);
    expect(ofClaude(made.box.fill.mock.calls)).toEqual([]);
    expect(made.box.issues.packages).not.toHaveBeenCalled();
    expect(claude.heard).toEqual([expect.stringMatching(/^You were interrupted[^]*1\.2$/)]);
  });

  it('leaves a file that cannot be read as it is', async () => {
    writeFileSync(join(dataDir, 'run.json'), '{"version":9}');
    await opened.close();
    made = pretendBox();
    claude = pretendWork(made);
    made.box.issues.left.mockResolvedValue([ISSUE_LEFT]);
    opened = await openRuns({ dataDir, made, gh });
    await opened.sessions.look();
    // What is there can be of the works that the file tells.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(made.box.issues.takeAway).not.toHaveBeenCalled();
    expect(made.box.forgetAll).not.toHaveBeenCalled();
    expect(opened.runs.state()).toEqual({
      ...{ runs: [], toSolve: [], unreadableRun: join(dataDir, 'run.json') },
    });
    await expect(begin()).rejects.toThrow('unreadable');
    expect(readFileSync(join(dataDir, 'run.json'), 'utf8')).toBe('{"version":9}');
  });
});
