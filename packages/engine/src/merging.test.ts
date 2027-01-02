import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Begin, Decision, Press, ToPress } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBox } from './box.ts';
import { id } from './fixtures/entries.ts';
import { ghByName } from './fixtures/gh-by-name.ts';
import { GhFailure } from './gh.ts';
import { waitFor } from './fixtures/wait-for.ts';
import { createMerges, createMerging, MERGE_PULL, mergeKind, type Merging } from './merging.ts';
import type { PullNow } from './repositories.ts';
import { createWork } from './work.ts';

const [COMMIT, OTHER, MADE] = ['a', 'b', 'c'].map((letter) => letter.repeat(40)) as [
  string,
  string,
  string,
];
const YES = id(1);
const ME = 'made-up-person';
const input = { repository: 7, number: 12, commit: COMMIT, decision: YES };
const on = { repository: 7, what: 'pull', id: 12 } as const;
const KEY = '7/pull/12';
const begin = { entry: 'begin', act: id(2), kind: MERGE_PULL, on, for: YES } satisfies Begin;
const decision = {
  ...{ entry: 'decision', decision: YES, kind: MERGE_PULL, on, commit: COMMIT },
} satisfies Decision;
const end = (merged: boolean, sha = COMMIT) => ({
  body: { merged, head: { sha }, merge_commit_sha: MADE },
});
const at = (status: string, more: object = {}) => ({
  ...{
    status: 202,
    body: { status, details: { message: 'Made-up words\n\n', uuid: 'u-1' }, ...more },
  },
});

let gh: ReturnType<typeof ghByName>;
let merging: Merging;
let kind: ReturnType<typeof mergeKind>;
let now: ToPress;
let way: 'squash' | undefined;

const press = (one: Partial<Press> = {}) =>
  merging.presses.set(YES, { commit: COMMIT, round: false, account: ME, ...one });
const names = () => gh.asked.map(({ name }) => name);
const sent = () =>
  gh.asked
    .filter(({ name }) => name === 'merge pull')
    .map((one) => JSON.parse(one.input ?? '') as object);
const why = () => merging.troubles.get(KEY)?.trouble;

beforeEach(() => {
  gh = ghByName();
  now = { is: 'open', commit: COMMIT, account: ME, isToConfirm: false, waits: 'your ok' };
  way = 'squash';
  merging = {
    ...createMerging(),
    now: vi.fn(() =>
      Promise.resolve({
        press: now,
        profile: { facts: { ways: { list: [] } }, choices: way ? { way } : {} },
      } as unknown as PullNow),
    ),
    commitOf: (one) => (one === YES ? COMMIT : undefined),
    onMerged: vi.fn(),
  };
  kind = mergeKind({ gh, merging, everyMs: 1 });
  gh.says('merge pull', at('pending'));
  gh.says('merge result', at('merged'));
  gh.says('pull end', end(true));
});

describe('a merge', () => {
  it('is of the commit that was shown, in the way of the profile, and is looked at after', async () => {
    press();
    const done = { outcome: 'done', found: { commit: MADE } };
    expect(await kind.do(input, id(2))).toEqual(done);
    expect(sent()).toEqual([
      ...[{ sha: COMMIT, merge_method: 'squash', merge_action: 'direct_merge' }].map((one) => ({
        ...one,
        bypass_rules: false,
      })),
    ]);
    expect(names()).toEqual(['merge pull', 'merge result', 'pull end']);
    expect(merging.onMerged).toHaveBeenCalledWith(7);
    expect(merging.merged.get(KEY)).toBe(COMMIT);
  });

  it('is waited for, while GitHub does it', async () => {
    press();
    let times = 0;
    gh.says('merge result', () => at((times += 1) < 3 ? 'pending' : 'merged'));
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'done' });
    expect(times).toBe(3);
  });

  it('asks nothing with no press, nor a second time with the same one', async () => {
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'failed' });
    expect(gh.asked).toEqual([]);
    press();
    await kind.do(input, id(2));
    await kind.do(input, id(3));
    expect(sent()).toHaveLength(1);
  });

  it.each<[Partial<ToPress>, string, string]>([
    [{ commit: OTHER }, 'other commit', 'moved'],
    [{ account: 'somebody' }, 'another account', 'refused'],
    [{ waits: 'its state' }, 'its state', 'refused'],
    [{ waits: 'an update' }, 'an update', 'refused'],
    [{ waits: 'an answer of GitHub' }, 'an answer of GitHub', 'refused'],
    [{ waits: 'another approval' }, 'another approval', 'refused'],
    [{ waits: 'your ok, with no approval' }, 'not told', 'refused'],
    [{ isToConfirm: true }, 'to confirm', 'refused'],
    [{ is: 'merged' }, 'merged already', 'refused'],
    [{ is: 'closed' }, 'closed', 'refused'],
  ])('asks GitHub for nothing when it finds %o', async (change, reason, kept) => {
    press();
    now = { ...now, ...change };
    expect(await kind.do(input, id(2))).toEqual({ outcome: 'failed', reason: kept });
    expect(why()).toEqual({ why: reason });
    expect(gh.asked).toEqual([]);
  });

  it('asks for nothing when GitHub cannot be read, or no way was chosen', async () => {
    press();
    merging.now = () => Promise.reject(new GhFailure('no network'));
    await kind.do(input, id(2));
    expect(why()).toEqual({ why: 'github', failure: { kind: 'no network' } });
    press();
    merging.now = () => Promise.reject(new Error('made up'));
    await kind.do(input, id(2));
    expect(why()).toEqual({ why: 'unexpected' });
    expect(gh.asked).toEqual([]);
  });

  it('asks for nothing when no way was chosen', async () => {
    press();
    way = undefined;
    await kind.do(input, id(2));
    expect([why(), gh.asked]).toEqual([{ why: 'to confirm' }, []]);
  });

  it('goes round an approval only when it was told, and when it is still missing', async () => {
    press({ round: true });
    now = { ...now, waits: 'your ok, with no approval' };
    await kind.do(input, id(2));
    press({ round: true });
    now = { ...now, waits: 'your ok' };
    await kind.do(input, id(3));
    expect(sent()).toMatchObject([{ bypass_rules: true }, { bypass_rules: false }]);
  });

  it.each([400, 403, 404, 422])('is refused with the words of GitHub: %i', async (status) => {
    // Its own, and the one that all of its calls can give.
    for (const body of [
      { status: 'failed', details: { message: `No. ${'x'.repeat(400)}` } },
      { message: `No. ${'x'.repeat(400)}` },
    ]) {
      press();
      gh.says('merge pull', { status, body });
      expect(await kind.do(input, id(2))).toEqual({ outcome: 'failed', reason: 'refused' });
      expect(why()).toEqual({ why: 'refused', said: `No. ${'x'.repeat(296)}` });
    }
  });

  it('is refused when GitHub says so after it began', async () => {
    press();
    gh.says('merge result', at('failed'));
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'failed' });
    expect(why()).toEqual({ why: 'refused', said: 'Made-up words' });
  });

  it('waits for the one that is at work already', async () => {
    press();
    gh.says('merge pull', { ...at('pending'), status: 409 });
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'done' });
  });

  it('is not clear when GitHub does not say it', async () => {
    gh.says('pull end', end(false));
    for (const said of [new GhFailure('no answer'), { status: 502, body: {} }, at('pending')]) {
      press();
      gh.says('merge pull', said);
      expect(await kind.do(input, id(2))).toBe('unclear');
    }
    press();
    gh.says('merge pull', new GhFailure('signed out'));
    expect(await kind.do(input, id(2))).toMatchObject({ outcome: 'failed' });
    expect(why()).toEqual({ why: 'github', failure: { kind: 'signed out' } });
  });
});

describe('whether it was merged', () => {
  it('is what GitHub says of that commit', async () => {
    expect(await kind.ask(begin)).toEqual({ happened: true, found: { commit: MADE } });
    gh.says('pull end', end(false));
    expect(await kind.ask(begin)).toEqual({ happened: false });
    gh.says('pull end', end(true, OTHER));
    expect(await kind.ask(begin)).toEqual({ happened: false });
    expect(why()).toEqual({ why: 'merged already' });
  });

  it('can be still to come', async () => {
    press();
    gh.says('merge result', new GhFailure('no answer'));
    gh.says('pull end', end(false));
    expect(await kind.do(input, id(2))).toBe('unclear');
    gh.says('merge result', at('pending'));
    expect(await kind.ask(begin)).toBe('running');
    gh.says('merge result', at('failed'));
    expect(await kind.ask(begin)).toEqual({ happened: false });
    expect(why()).toEqual({ why: 'refused', said: 'Made-up words' });
  });

  it('is not known either when GitHub is at work on it for minutes', async () => {
    vi.useFakeTimers();
    gh.says('merge pull', at('pending'));
    gh.says('merge result', at('pending'));
    gh.says('pull end', end(false));
    merging.requests.set(KEY, 'made-up');
    expect(await kind.ask(begin)).toBe('running');
    vi.advanceTimersByTime(2 * 60_000);
    expect(await kind.ask(begin)).toBe('running');
    expect(merging.unanswered.size).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(await kind.ask(begin)).toBe('running');
    expect(merging.unanswered.get(KEY)).toEqual({ kind: 'no answer' });
    // Another request has its own time.
    merging.requests.set(KEY, 'another');
    expect(await kind.ask(begin)).toBe('running');
    expect(merging.unanswered.size).toBe(0);
    vi.useRealTimers();
  });

  it('is not known while GitHub does not answer, or with no decision', async () => {
    gh.says('pull end', new GhFailure('no network'));
    await expect(kind.ask(begin)).rejects.toThrow('no network');
    expect(merging.unanswered.get(KEY)).toEqual({ kind: 'no network' });
    gh.says('pull end', { status: 404, body: {} });
    await expect(kind.ask(begin)).rejects.toThrow('not found');
    gh.says('pull end', end(true));
    await kind.ask(begin);
    expect(merging.unanswered.size).toBe(0);
    expect(await kind.ask({ ...begin, for: id(9) })).toBe('cannot tell');
  });
});

it('follows a yes of this life of the program alone', async () => {
  press();
  expect(await kind.stillMeant?.(decision, [])).toBe(true);
  merging.presses.clear();
  expect(await kind.stillMeant?.(decision, [])).toBe('never');
  expect(why()).toEqual({ why: 'cut' });
  // Why it was not is known better already.
  merging.troubles.set(KEY, { commit: COMMIT, trouble: { why: 'merged already' } });
  await kind.stillMeant?.(decision, []);
  expect(why()).toEqual({ why: 'merged already' });
});

describe('the press of the person', () => {
  const listedPull = { number: 12 };
  let open: { number: number }[];
  let merged: object[];
  let listed: number;
  let others: object[];
  let choices: object;
  let dataDir: string;
  let work: ReturnType<typeof createWork>;
  let merges: ReturnType<typeof createMerges>;
  const readSoon = vi.fn();
  const pull = {
    ...listedPull,
    commit: COMMIT,
    title: 'made up',
    headline: 'feat: made up (#12)',
    account: ME,
  };
  const toRead = { body: 'Made-up text', files: 2, changedAt: 5, closing: [] };
  const pressed = { repository: 7, number: 12, commit: COMMIT, round: false, account: ME };
  const last = () => merges.state().merges[0];

  beforeEach(async () => {
    open = [listedPull];
    merged = [];
    listed = 7;
    others = [];
    choices = { way: 'squash', release: { how: 'by itself', workflow: 'release.yml' } };
    dataDir = await mkdtemp(join(tmpdir(), 'monster-oven-merging-'));
    const box = createBox({ env: {}, cwd: dataDir, program: 'made-up-and-not-there' });
    work = createWork({
      dataDir,
      gh,
      box,
      language: () => 'en',
      quietMs: 50,
      log: () => undefined,
    });
    readSoon.mockReset();
    merges = createMerges({
      ...work,
      repositories: {
        state: () =>
          ({
            repositories: [{ id: listed, open: { pulls: { list: open } }, merged }, ...others],
          }) as never,
        readSoon,
        pullNow: () =>
          Promise.resolve({
            ...{
              pull: { ...pull, ...toRead },
              required: ['Tests'],
              press: now,
              profile: { facts: { ways: { list: [] } }, choices },
            },
            facts: { releaseFiles: ['.releaserc.json'] },
          } as unknown as PullNow),
      },
    });
    await work.journal.start();
  });
  afterEach(async () => {
    work.acts.stop();
    await work.journal.stop();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 10 });
  });

  it('merges, and says so until the list of GitHub does', async () => {
    await merges.merge(pressed);
    expect(last()).toEqual({
      ...{ repository: 7, number: 12, commit: COMMIT, is: 'merging' },
      since: expect.any(Number) as number,
    });
    await waitFor(() => {
      expect(last()).toEqual({ repository: 7, number: 12, commit: COMMIT, is: 'merged' });
    });
    expect(readSoon).toHaveBeenCalledWith(7);
    // The list of those that are merged can come later than that of those that are open.
    open = [];
    expect(last()?.is).toBe('merged');
    merged = [{ number: 12, release: { is: 'not started' } }];
    expect(merges.state().merges).toEqual([]);
  });

  it('is for one pull request at a time', async () => {
    let answer = (): void => undefined;
    gh.says('merge pull', async () => {
      await new Promise<void>((resolve) => (answer = resolve));
      return at('pending');
    });
    await merges.merge(pressed);
    expect(() => merges.merge({ ...pressed, number: 13 })).toThrow('merging');
    await waitFor(() => {
      expect(sent()).toHaveLength(1);
    });
    expect(() => merges.merge(pressed)).toThrow('merging');
    answer();
    await waitFor(() => {
      expect(last()?.is).toBe('merged');
    });
    expect(sent()).toHaveLength(1);
  });

  it('says why it was not merged, until the next press', async () => {
    now = { ...now, commit: OTHER };
    await merges.merge(pressed);
    await waitFor(() => {
      expect(last()).toMatchObject({ is: 'not merged', trouble: { why: 'other commit' } });
    });
    // Also when it is not in the list any more: the person can still be on its page.
    open = [];
    expect(last()).toMatchObject({ is: 'not merged', trouble: { why: 'other commit' } });
    listed = 8;
    expect(merges.state().merges).toEqual([]);
    listed = 7;
    now = { ...now, commit: COMMIT };
    await merges.merge(pressed);
    expect(last()?.is).toBe('merging');
  });

  it('says that GitHub does not answer', async () => {
    gh.says('merge pull', new GhFailure('no answer'));
    gh.says('pull end', new GhFailure('no network'));
    await merges.merge(pressed);
    await waitFor(() => {
      expect(last()).toMatchObject({ is: 'merging', unanswered: { kind: 'no network' } });
    });
  });

  it('holds back only its own repository, when GitHub tells nothing of it', async () => {
    others = [{ id: 9 }];
    gh.says('merge pull', new GhFailure('no answer'));
    gh.says('pull end', { status: 404, body: {} });
    await merges.merge(pressed);
    expect(() => merges.merge({ ...pressed, repository: 9 })).toThrow('merging');
    await waitFor(() => {
      expect(last()).toMatchObject({ is: 'merging', unanswered: { kind: 'not found' } });
    });
    expect(() => merges.merge({ ...pressed, number: 13 })).toThrow('merging');
    await merges.merge({ ...pressed, repository: 9 });
    await waitFor(() => {
      expect(sent()).toHaveLength(2);
    });
  });

  it('asks nothing of a repository that is not there, or with no journal', () => {
    expect(() => merges.merge({ ...pressed, repository: 8 })).toThrow('not listed');
    vi.spyOn(work.journal, 'state').mockReturnValue('damaged');
    expect(() => merges.merge(pressed)).toThrow('no journal');
    expect(gh.asked).toEqual([]);
  });

  it('comes after a look, which tells what it does', async () => {
    const shown = { number: 12, title: 'made up', commit: COMMIT };
    expect(await merges.look(pressed)).toEqual({
      ...{ pull: shown, way: 'squash', round: false, comesOut: 'not known' },
      ...{ toRead, required: ['Tests'], account: ME },
    });
    const stable = { is: 'out', version: { name: 'v1.0.0' } };
    const beta = { is: 'out', version: { name: 'v1.0.0-beta.1' } };
    for (const [releases, comesOut] of [
      [[{ is: 'nothing' }, { ...stable, byItsRun: true }], 'version'],
      // It was made from another branch, and is the first that holds the last change.
      [[stable, beta], 'beta'],
      [[stable], 'not known'],
    ] as const) {
      merged = releases.map((release) => ({ release }));
      expect(await merges.look(pressed)).toMatchObject({ comesOut });
    }
    now = { ...now, waits: 'your ok, with no approval' };
    expect(await merges.look(pressed)).toMatchObject({ round: true });
    now = { ...now, waits: 'its state' };
    expect(await merges.look(pressed)).toMatchObject({ round: false, whyNot: 'its state' });
    choices = { ...choices, way: 'merge' };
    expect(await merges.look(pressed)).toMatchObject({ way: 'merge', comesOut: 'not known' });
    expect(gh.asked).toEqual([]);
  });
});
