import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IssueRef, JournalState } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueReply, type MadeUpIssue, type Replies } from './fixtures/made-up-github.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { GhFailure } from './gh.ts';
import { NO_ORDER, openNextFile, type KeptNext } from './next-file.ts';
import { createNext, type Next, type ToldIssue } from './next.ts';
import type { WholeFile } from './whole-file.ts';

const SHOP = { id: 7, nodeId: 'R_7' };
const TOOLS = { id: 8, nodeId: 'R_8' };

let folder: string;
let replies: Replies;
let gh: ReturnType<typeof pretendGh>;
let journal: JournalState;
let next: Next;
/** Those that Claude is at work on. */
let inWork: readonly number[];
const path = () => join(folder, 'next.json');

async function open(change: Partial<WholeFile<never>> = {}): Promise<Next> {
  const file = { ...(await openNextFile(folder)), ...change };
  const opened = await createNext({
    ...{ gh, file, journal: { state: () => journal } },
    isInWork: ({ number }) => inWork.includes(number),
  });
  await opened.only([7, 8]);
  return opened;
}

function onGitHub(number: number, one: MadeUpIssue = {}, repository = 7): void {
  replies = { ...replies, ...issueReply(repository, number, one) };
  gh.says(replies);
}

/** Reads it, then marks it last. */
async function mark(number: number, one: MadeUpIssue = {}, size: 'full' | 'short' = 'full') {
  onGitHub(number, one);
  const { seen } = await next.read(SHOP, number);
  const others = next.state().next.filter((one) => one.number !== number);
  await next.mark({ seen, size, after: others.at(-1) ?? null });
}
const order = (of = next) => of.state().next.map(({ number }) => number);
const changed = (of = next) => of.state().changedIssues.map(({ number }) => number);
const ref = (number: number): IssueRef => ({ repository: 7, number });

/** A read of what is open in the shop, which tells these. */
async function told(...issues: ToldIssue[]): Promise<void> {
  next.ask(7).told(issues);
  await next.only([7, 8]);
}
const as = (number: number, body = 'Made-up text', title = 'Made-up issue'): ToldIssue => ({
  ...{ nodeId: `I_7_${String(number)}`, is: 'open', title, body },
});

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'monster-oven-next-'));
  replies = {};
  gh = pretendGh();
  journal = 'usable';
  inWork = [];
  next = await open();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

describe('an issue that is read', () => {
  it('is told as it is on GitHub, with who wrote it', async () => {
    onGitHub(12, { title: 'A <b>title</b>', body: 'One\r\nTwo', mine: false, author: 'somebody' });
    expect(await next.read(SHOP, 12)).toEqual({
      ...{ repository: 7, number: 12, title: 'A <b>title</b>', body: 'One\nTwo' },
      ...{ url: 'https://github.com/acme/made-up-shop/issues/12', mine: false, author: 'somebody' },
      seen: expect.stringMatching(/^[\w-]{36}$/) as string,
    });
  });

  it('has no author when the account was deleted', async () => {
    onGitHub(12, { author: null, mine: false });
    expect(await next.read(SHOP, 12)).not.toHaveProperty('author');
  });

  it.each<[string, () => void]>([
    [
      'closed',
      () => {
        onGitHub(12, { open: false });
      },
    ],
    [
      'not there, or a pull request',
      () => {
        const errors = [{ type: 'NOT_FOUND', path: ['node', 'issue'] }];
        gh.says({
          'issue R_7 12': { body: { data: { node: { databaseId: 7, issue: null } }, errors } },
        });
      },
    ],
  ])('is refused when it is %s', async (_, happens) => {
    happens();
    await expect(next.read(SHOP, 12)).rejects.toMatchObject({ kind: 'not open' });
  });

  it('says why when GitHub cannot be read, and changes nothing', async () => {
    await mark(12);
    gh.says(new GhFailure('no network'));
    await expect(next.read(SHOP, 12)).rejects.toMatchObject({ kind: 'no network' });
    gh.says({
      'issue R_7 12': { body: { data: { node: null }, errors: [{ type: 'FORBIDDEN' }] } },
    });
    await expect(next.read(SHOP, 12)).rejects.toMatchObject({ kind: 'unexpected' });
    expect(order()).toEqual([12]);
  });
});

describe('an issue that an open pull request closes', () => {
  const withPulls = (number: number, ...closedBy: number[]): ToldIssue => ({
    ...(as(number) as ToldIssue & { is: 'open' }),
    closedBy,
  });

  it('leaves what comes next, and does not come back by itself when that one is closed', async () => {
    await mark(1);
    await mark(2);
    await told(withPulls(1, 15), as(2));
    expect([order(), changed()]).toEqual([[2], []]);
    await told(as(1), as(2));
    expect([order(), changed(), order(await open())]).toEqual([[2], [], [2]]);
  });

  it('is told with those that are open now, of its own repository', async () => {
    const closedBy = [
      { number: 15 },
      { number: 14, state: 'MERGED' },
      { number: 13, state: 'CLOSED' },
      { number: 12, of: 8 },
    ] as const;
    onGitHub(1, { closedBy });
    expect(await next.read(SHOP, 1)).toMatchObject({ closedBy: [15] });
    onGitHub(1, { closedBy: closedBy.slice(1) });
    expect(await next.read(SHOP, 1)).not.toHaveProperty('closedBy');
  });

  it('is told also when GitHub does not give one of them', async () => {
    onGitHub(1, { closedBy: [{ number: 15 }] });
    const [[name, { body }]] = Object.entries(replies) as [[string, { body: object }]];
    const path = ['node', 'issue', 'closedByPullRequestsReferences', 'nodes', 1];
    gh.says({ [name]: { body: { ...body, errors: [{ type: 'FORBIDDEN', path }] } } });
    expect(await next.read(SHOP, 1)).toMatchObject({ number: 1, closedBy: [15] });
  });

  it('is put there only when the person says that they know of it', async () => {
    onGitHub(1, { closedBy: [{ number: 15 }] });
    const { seen } = await next.read(SHOP, 1);
    const choice = { seen, size: 'short', after: null } as const;
    await expect(next.mark(choice)).rejects.toMatchObject({ kind: 'has pull' });
    expect(order()).toEqual([]);
    await next.mark({ ...choice, allTheSame: true });
    // From then on that one takes it away no more, and a place can be changed with no more asking.
    await told(withPulls(1, 15));
    await next.mark({ ...choice, seen: (await next.read(SHOP, 1)).seen });
    expect([order(), order(await open())]).toEqual([[1], [1]]);
    expect((await next.toStart(SHOP, 1)).number).toBe(1);
    await told(withPulls(1, 15, 16));
    expect(order()).toEqual([]);
  });

  it('does not start when it was opened since the last reading', async () => {
    await mark(1);
    onGitHub(1, { closedBy: [{ number: 15 }] });
    await expect(next.toStart(SHOP, 1)).rejects.toMatchObject({ kind: 'has pull' });
    expect(order()).toEqual([]);
  });

  it('does not start with another text, whatever pull request the person knew of', async () => {
    onGitHub(1, { closedBy: [{ number: 15 }] });
    const { seen } = await next.read(SHOP, 1);
    await next.mark({ seen, size: 'short', after: null, allTheSame: true });
    onGitHub(1, { closedBy: [{ number: 15 }], body: 'Another text' });
    await expect(next.toStart(SHOP, 1)).rejects.toMatchObject({ kind: 'text changed' });
    expect([order(), changed()]).toEqual([[], [1]]);
  });

  it('stays while Claude is at work on it: its text has still to be followed', async () => {
    await mark(1);
    inWork = [1];
    await told(withPulls(1, 15));
    expect(order()).toEqual([1]);
    await told({ ...withPulls(1, 15), body: 'Another text' } as ToldIssue);
    expect([order(), changed()]).toEqual([[], [1]]);
  });

  it('keeps the mark of a text that changed', async () => {
    await mark(1);
    await told({ ...withPulls(1, 15), body: 'Another text' } as ToldIssue);
    expect([order(), changed()]).toEqual([[], [1]]);
    await told(withPulls(1, 15));
    expect(changed()).toEqual([1]);
  });
});

describe('a choice of the person', () => {
  it('has the place, the size and the text that was read', async () => {
    await mark(1, { title: 'First', body: 'Text one' }, 'short');
    await mark(2);
    onGitHub(3, { mine: false });
    const { seen } = await next.read(SHOP, 3);
    await next.mark({ seen, size: 'full', after: ref(1) });
    expect(order()).toEqual([1, 3, 2]);
    expect(next.state().next[0]).toEqual({
      ...{ ...ref(1), title: 'First', size: 'short' },
      url: 'https://github.com/acme/made-up-shop/issues/1',
    });
    expect(JSON.parse(await readFile(path(), 'utf8'))).toMatchObject({
      next: [{ number: 1, body: 'Text one', size: 'short', mine: true }, { mine: false }, {}],
    });
  });

  it('is still there at the next start, with nothing lost', async () => {
    await mark(1, {}, 'short');
    await mark(2);
    await told(as(1, 'Another text'));
    const again = await open();
    expect(again.state()).toEqual(next.state());
    expect([order(again), changed(again)]).toEqual([[2], [1]]);
  });

  it('is never short for an issue of somebody else, whoever asks', async () => {
    await mark(1, { mine: false }, 'short');
    expect(next.state().next).toMatchObject([{ size: 'full' }]);
  });

  it('changes the size and the place of one that is there, and the same press twice is one', async () => {
    await mark(1);
    await mark(2);
    const { seen } = await next.read(SHOP, 1);
    const again = { seen, size: 'short', after: ref(2) } as const;
    await Promise.all([next.mark(again), next.mark(again)]);
    expect(order()).toEqual([2, 1]);
    expect(next.state().next[1]).toMatchObject({ size: 'short' });
  });

  it('moves, and goes back to triage', async () => {
    for (const number of [1, 2, 3]) await mark(number);
    await next.move({ ...ref(3), after: null });
    expect(order()).toEqual([3, 1, 2]);
    await next.toTriage(ref(1));
    await next.toTriage(ref(1));
    expect([order(), changed()]).toEqual([[3, 2], []]);
    expect(await readFile(path(), 'utf8')).not.toContain('I_7_1"');
  });

  it('is one order for all the repositories', async () => {
    await mark(1);
    onGitHub(1, {}, 8);
    const { seen } = await next.read(TOOLS, 1);
    await next.mark({ seen, size: 'full', after: null });
    expect(next.state().next.map(({ repository }) => repository)).toEqual([8, 7]);
  });

  it.each<[string, () => Promise<unknown>, string]>([
    [
      'a text that is not known',
      () => next.mark({ seen: 'made-up', size: 'full', after: null }),
      'read again',
    ],
    ['a place that is gone', () => next.move({ ...ref(1), after: ref(9) }), 'other order'],
    ['an issue that is gone', () => next.move({ ...ref(9), after: null }), 'other order'],
  ])('is refused with %s, and changes nothing', async (_, choice, kind) => {
    await mark(1);
    await expect(choice()).rejects.toMatchObject({ kind });
    expect(order()).toEqual([1]);
  });

  it('is refused for a repository that was taken off while it was read', async () => {
    onGitHub(1);
    const { seen } = await next.read(SHOP, 1);
    await next.only([8]);
    const choice = next.mark({ seen, size: 'full', after: null });
    await expect(choice).rejects.toMatchObject({ kind: 'not listed' });
  });

  it('is not taken while the journal cannot be used', async () => {
    await mark(1);
    journal = 'damaged';
    await expect(next.toTriage(ref(1))).rejects.toMatchObject({ kind: 'no journal' });
    expect(order()).toEqual([1]);
  });

  it('is not taken when it cannot be written, and the log has no title', async () => {
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const code = Object.assign(new Error('made up'), { code: 'ENOSPC' });
    next = await open({ write: () => Promise.reject(code) });
    await expect(mark(1)).rejects.toMatchObject({ kind: 'not saved' });
    expect(order()).toEqual([]);
    expect(log.mock.calls).toEqual([['What comes next was not written: ENOSPC']]);
  });

  it('is refused over a file that cannot be read, which stays as it was', async () => {
    await writeFile(path(), 'made up');
    next = await open();
    expect(next.state()).toEqual({ next: [], changedIssues: [], unreadableNext: path() });
    await expect(mark(1)).rejects.toMatchObject({ kind: 'unreadable next' });
    await told(as(1));
    expect(await readFile(path(), 'utf8')).toBe('made up');
  });

  it('is refused for one more than GitHub can be asked about', async () => {
    const one = { repository: 7, mine: true, title: '', url: '', body: '' };
    const full = Array.from({ length: 100 }, (_, at) => at + 1).map((number): KeptNext => ({
      ...one,
      size: 'full',
      number,
      nodeId: `I_7_${String(number)}`,
    }));
    await (await openNextFile(folder)).write({ ...NO_ORDER, next: full });
    next = await open();
    await expect(mark(101)).rejects.toMatchObject({ kind: 'too many' });
    await mark(100, {}, 'short');
    expect(order()).toHaveLength(100);
  });
});

describe('an issue that changes on GitHub while it waits', () => {
  it.each([
    ['text', as(1, 'Another text')],
    ['title', as(1, 'Made-up text', 'Another title')],
  ])('goes back to triage with another %s, and it is known why', async (_, now) => {
    await mark(1);
    await mark(2);
    expect(next.ask(7).ids).toEqual(['I_7_1', 'I_7_2']);
    await told(now, as(2));
    expect([order(), changed()]).toEqual([[2], [1]]);
    // Also when the old text comes back: that yes is over.
    await told(as(1), as(2));
    expect([order(), changed()]).toEqual([[2], [1]]);
  });

  it('has the size that the person chose, also at the next start', async () => {
    await mark(1);
    await mark(2, {}, 'short');
    await told(as(1, 'Another text'), as(2, 'Another text'));
    for (const one of [next, await open()])
      expect(one.state().changedIssues).toMatchObject([
        { ...ref(1), size: 'full' },
        { ...ref(2), size: 'short' },
      ]);
  });

  it('is full when its size was not kept: an older file has none', async () => {
    const { title, url } = { title: 'Made-up issue', url: 'https://github.com/acme/shop/issues/1' };
    const old = { ...ref(1), nodeId: 'I_7_1', title, url };
    await writeFile(path(), JSON.stringify({ ...NO_ORDER, changed: [old] }));
    next = await open();
    expect(next.state().changedIssues).toEqual([{ ...ref(1), title, url, size: 'full' }]);
  });

  it('has the title that it has now, however many times it changes, also at the next start', async () => {
    await mark(1);
    for (const title of ['Another title', 'The last title']) await told(as(1, 'Any text', title));
    for (const one of [next, await open()])
      expect(one.state().changedIssues).toMatchObject([{ ...ref(1), title: 'The last title' }]);
  });

  it('is marked again once it is read, and is not said to be changed any more', async () => {
    await mark(1);
    await told(as(1, 'Another text'));
    await mark(1, { body: 'Another text' });
    await told(as(1, 'Another text'));
    expect([order(), changed()]).toEqual([[1], []]);
  });

  it('goes back also when it is the person who reads the new text', async () => {
    await mark(1);
    onGitHub(1, { title: 'Another title', body: 'Another text' });
    expect((await next.read(SHOP, 1)).body).toBe('Another text');
    expect(next.state().changedIssues).toMatchObject([{ ...ref(1), title: 'Another title' }]);
    expect([order(), changed()]).toEqual([[], [1]]);
  });

  it('leaves when it is gone, also if it had changed', async () => {
    await mark(1);
    await mark(2);
    await told(as(1, 'Another text'));
    await told({ nodeId: 'I_7_1', is: 'gone' }, { nodeId: 'I_7_2', is: 'gone' });
    expect([order(), changed()]).toEqual([[], []]);
    await mark(3);
    onGitHub(3, { open: false });
    await expect(next.read(SHOP, 3)).rejects.toMatchObject({ kind: 'not open' });
    expect(order()).toEqual([]);
  });

  it('stays when nothing is said of it', async () => {
    await mark(1);
    await told();
    expect(order()).toEqual([1]);
  });

  it('is not judged by a read that began before the person read it', async () => {
    await mark(1);
    const before = next.ask(7);
    await mark(1, { body: 'Another text' });
    before.told([as(1)]);
    await next.only([7, 8]);
    expect([order(), changed()]).toEqual([[1], []]);
  });

  it('is known when the disk refuses it, and again at the next start', async () => {
    vi.spyOn(console, 'error').mockReturnValue();
    await mark(1);
    next = await open({ write: () => Promise.reject(new Error('made up')) });
    await told(as(1, 'Another text'));
    expect(changed()).toEqual([1]);
    expect(order(await open())).toEqual([1]);
  });

  it('is not written in the file of another engine', async () => {
    await mark(1);
    journal = 'led elsewhere';
    await told(as(1, 'Another text'));
    expect(changed()).toEqual([1]);
    expect(order(await open())).toEqual([1]);
  });
});

it('forgets what was marked in a repository that is taken off', async () => {
  await mark(1);
  await told(as(1, 'Another text'));
  await mark(2);
  await next.only([8]);
  expect([order(), changed()]).toEqual([[], []]);
  expect(await readFile(path(), 'utf8')).not.toContain('Made-up');
});
