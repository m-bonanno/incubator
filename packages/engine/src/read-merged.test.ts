import { describe, expect, it } from 'vitest';
import {
  mergedReply,
  type MadeUpMerged,
  type MadeUpTag,
  type Replies,
} from './fixtures/made-up-github.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { createReadMerged } from './read-merged.ts';

const IDS = { id: 7, nodeId: 'R_7' };
const RELEASE = '.github/workflows/release.yml';
const sha = (letter: string) => letter.repeat(40);
const at = (hour: number) => `2027-01-01T${String(hour).padStart(2, '0')}:00:00Z`;

const one = (number: number, letter: string, hour: number, more: Partial<MadeUpMerged> = {}) => ({
  ...{ number, commit: sha(letter), at: at(hour), runs: [{ path: RELEASE }] },
  ...more,
});
const holds = (commit: string, later: string, status: string): Replies => ({
  [`repositories/7/compare/${sha(commit)}...${sha(later)}?per_page=1&page=2`]: { body: { status } },
});
function from(
  all: readonly MadeUpMerged[],
  tags: readonly MadeUpTag[] = [],
  more: Replies = {},
  allTags?: number,
) {
  const reply = mergedReply({ id: 7, name: 'acme/shop' }, 'dev', all, tags, allTags);
  const gh = pretendGh({ ...reply, ...more });
  const read = createReadMerged(gh);
  return {
    ...{ gh, read: async () => (await read(IDS, 'dev')).list },
    versions: async () => (await read(IDS, 'dev')).versions,
  };
}

it('has the last ones, the newest first, with their commit and what ran on it', async () => {
  const { read } = from([one(1, 'a', 9), one(3, 'c', 11), one(2, 'b', 10)]);
  const list = await read();
  expect(list.map(({ number }) => number)).toEqual([3, 2, 1]);
  expect(list[0]).toEqual({
    ...{ number: 3, title: 'made up', url: 'https://github.com/acme/shop/pull/3' },
    ...{ commit: sha('c'), at: Date.parse(at(11)), author: 'made-up-person' },
    ...{ whole: true, versionKnown: true },
    runs: [
      {
        ...{ path: RELEASE, is: 'ended', url: 'https://github.com/acme/shop/actions/runs/1' },
        ...{ began: Date.parse(at(11)), ended: Date.parse(at(11)) + 60_000 },
      },
    ],
  });
});

it('says which issues of its repository it closes, also when one cannot be read', async () => {
  const closes = [44, { number: 3, of: 8 }, { number: 45, open: false }];
  const all = [one(2, 'b', 10, { closes }), one(1, 'a', 9)];
  const list = await from(all).read();
  expect(list.map((pull) => pull.closes)).toEqual([[44, 45], undefined]);

  const reply = mergedReply({ id: 7, name: 'acme/shop' }, 'dev', all);
  const [[name, { body }]] = Object.entries(reply) as [[string, { body: object }]];
  const path = ['node', 'pullRequests', 'nodes', 0, 'closingIssuesReferences', 'nodes', 1];
  const errors = [{ type: 'FORBIDDEN', path }];
  expect(await from(all, [], { [name]: { body: { ...body, errors } } }).read()).toHaveLength(2);
});

it('has ten at most', async () => {
  const { read } = from(Array.from({ length: 12 }, (_, hour) => one(hour + 1, 'a', hour)));
  expect((await read()).map(({ number }) => number)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
});

it.each([
  ['QUEUED', 'running'],
  ['IN_PROGRESS', 'running'],
  ['SUCCESS', 'ended'],
  ['NEUTRAL', 'ended'],
  ['SKIPPED', 'ended'],
  ['CANCELLED', 'cancelled'],
  ['FAILURE', 'failed'],
  ['TIMED_OUT', 'failed'],
  ['STARTUP_FAILURE', 'failed'],
  ['A_NEW_WORD', 'failed'],
])('says what a run is when GitHub says %s', async (word, is) => {
  const [first] = await from([one(1, 'a', 9, { runs: [{ path: RELEASE, word }] })]).read();
  expect(first?.runs).toMatchObject([{ is }]);
});

it('has the last run of a workflow, and only those that the merge began', async () => {
  const runs = [
    { path: RELEASE, word: 'FAILURE', number: 4 },
    { path: RELEASE, word: 'SUCCESS', number: 5 },
    { path: 'other.yml', event: 'dynamic', word: 'FAILURE', number: 9 },
  ];
  const [first] = await from([one(1, 'a', 9, { runs })]).read();
  expect(first?.runs).toMatchObject([{ path: RELEASE, is: 'ended' }]);
});

it('has one that began after another workflow', async () => {
  const runs = [{ path: RELEASE, event: 'workflow_run', word: 'FAILURE', number: 2 }];
  const [first] = await from([one(1, 'a', 9, { runs })]).read();
  expect(first?.runs).toMatchObject([{ path: RELEASE, is: 'failed' }]);
  const [unnamed] = await from([one(1, 'a', 9, { runs: [{ event: 'workflow_run' }] })]).read();
  expect(unnamed?.whole).toBe(false);
});

it('leaves out one that was skipped after another workflow: it can be of another change', async () => {
  const failed = { path: RELEASE, event: 'workflow_run', word: 'FAILURE', number: 4 };
  const skipped = { path: RELEASE, event: 'workflow_run', word: 'SKIPPED', number: 5 };
  for (const [runs, is] of [
    [[failed, skipped], 'failed'],
    [[skipped, failed], 'failed'],
    [[{ ...skipped, number: 3 }, failed], 'failed'],
    [[skipped], 'skipped'],
  ] as const) {
    const [first] = await from([one(1, 'a', 9, { runs })]).read();
    expect(first?.runs).toMatchObject([{ path: RELEASE, is }]);
  }
});

it('is not whole when GitHub left a run out, or does not say of which file it is', async () => {
  const [more] = await from([one(1, 'a', 9, { totalRuns: 31 })]).read();
  const [unnamed] = await from([one(1, 'a', 9, { runs: [{}] })]).read();
  expect([more, unnamed]).toMatchObject([
    { whole: false, versionKnown: true },
    { whole: false, versionKnown: true },
  ]);
});

it('has the version whose tag is on its commit, with no other question', async () => {
  for (const annotated of [false, true]) {
    const tag = { name: 'v1.0.0-beta.2', commit: sha('a'), at: at(9), annotated };
    const { gh, read } = from([one(1, 'a', 9)], [tag]);
    expect((await read())[0]).toMatchObject({
      version: {
        name: 'v1.0.0-beta.2',
        url: 'https://github.com/acme/shop/releases/tag/v1.0.0-beta.2',
      },
      tagCommitAt: Date.parse(at(9)),
    });
    expect(gh.ask).toHaveBeenCalledTimes(1);
  }
});

it('has the first version that holds it, when two merges before it had none', async () => {
  const failed = { runs: [{ path: RELEASE, word: 'FAILURE' }] };
  const { gh, read } = from(
    [one(3, 'c', 12), one(2, 'b', 11, failed), one(1, 'a', 10, failed)],
    [
      { name: 'v1.0.0-beta.4', commit: sha('d'), at: at(13) },
      { name: 'v1.0.0-beta.3', commit: sha('c'), at: at(12) },
      { name: 'v1.0.0-beta.2', commit: sha('9'), at: at(9) },
    ],
    { ...holds('b', 'c', 'ahead'), ...holds('a', 'c', 'ahead') },
  );
  const names = async () => (await read()).map(({ version }) => version?.name);
  expect(await names()).toEqual(['v1.0.0-beta.3', 'v1.0.0-beta.3', 'v1.0.0-beta.3']);
  const asked = gh.ask.mock.calls.length;
  // What a commit holds never changes: it is asked once.
  await names();
  expect(gh.ask).toHaveBeenCalledTimes(asked + 1);
});

it('has none when the later ones do not hold it, and looks past a tag that is no version', async () => {
  const { read } = from(
    [one(1, 'a', 9)],
    [
      { name: 'v0.9.9', commit: sha('e'), at: at(11) },
      { name: 'latest', commit: sha('a'), at: at(9) },
    ],
    holds('a', 'e', 'diverged'),
  );
  const [first] = await read();
  expect(first).toMatchObject({ versionKnown: true });
  expect(first).not.toHaveProperty('version');
});

it('looks at five tags each time, and goes on from there', async () => {
  const letters = ['2', '3', '4', '5', '6', '7', '8'];
  const tags = letters.map((letter, hour) => ({
    ...{ name: `v0.0.${letter}`, commit: sha(letter), at: at(10 + hour) },
  }));
  const answers = letters.map((letter) =>
    holds('a', letter, letter === '8' ? 'ahead' : 'diverged'),
  );
  const { gh, read } = from([one(1, 'a', 9)], tags, Object.assign({}, ...answers) as Replies);
  const [first] = await read();
  expect(first).toMatchObject({ versionKnown: false });
  expect(first).not.toHaveProperty('version');
  expect(gh.ask).toHaveBeenCalledTimes(1 + 5);
  expect((await read())[0]).toMatchObject({ versionKnown: true, version: { name: 'v0.0.8' } });
});

it('does not know the version when older tags than those were not read', async () => {
  const tags = [{ name: 'v0.9.9', commit: sha('e'), at: at(11) }];
  const answer = holds('a', 'e', 'diverged');
  const known = async (hour: number, allTags: number) =>
    (await from([one(1, 'a', hour)], tags, answer, allTags).read())[0]?.versionKnown;
  expect(await known(9, 2)).toBe(false);
  expect(await known(9, 1)).toBe(true);
  // All those that were not read are from before it.
  expect(await known(12, 2)).toBe(true);
});

it('does not know the version when GitHub does not say what one holds', async () => {
  const tags = [{ name: 'v1.0.0', commit: sha('e'), at: at(11) }];
  const [first] = await from([one(1, 'a', 9)], tags).read();
  expect(first).toMatchObject({ whole: true, versionKnown: false });
});

it('is nothing of another repository', async () => {
  const reply = mergedReply({ id: 8 }, 'dev', []);
  const gh = pretendGh({ 'merged R_7 dev': reply['merged R_8 dev'] ?? { body: {} } });
  await expect(createReadMerged(gh)(IDS, 'dev')).rejects.toThrow('not found');
});

it('says which one is of the person', async () => {
  const [mine, other] = await from([one(2, 'b', 10, { mine: true }), one(1, 'a', 9)]).read();
  expect(mine).toMatchObject({ mine: true });
  expect(other).not.toHaveProperty('mine');
});

it('says when a version came out, if it has a release on GitHub', async () => {
  const tags = [
    { name: 'v1.1.0', commit: sha('b'), at: at(10), out: at(12) },
    { name: 'v1.0.0', commit: sha('a'), at: at(9) },
  ];
  const [second, first] = await from([one(2, 'b', 10), one(1, 'a', 9)], tags).read();
  expect(second?.version).toMatchObject({ name: 'v1.1.0', at: Date.parse(at(12)) });
  expect(first?.version).not.toHaveProperty('at');
});

describe('the last versions', () => {
  const tag = (name: string, hour: number) => ({ name, commit: sha('a'), at: at(hour) });

  it.each<[string, MadeUpTag[], object]>([
    ['none', [tag('latest', 9)], {}],
    [
      'one for everybody, and the beta after it',
      [tag('v1.1.0-beta.2', 12), tag('v1.1.0-beta.1', 11), tag('v1.0.0', 10)],
      { all: 'v1.0.0', beta: 'v1.1.0-beta.2' },
    ],
    ['only a beta', [tag('v1.0.0-beta.1', 9)], { beta: 'v1.0.0-beta.1' }],
    [
      'no beta that is older than the one for everybody',
      [tag('v1.1.0', 12), tag('v1.1.0-beta.1', 11)],
      { all: 'v1.1.0' },
    ],
  ])('are %s', async (_, tags, names) => {
    const { all, beta } = await from([], tags).versions();
    const told = { ...(all && { all: all.name }), ...(beta && { beta: beta.name }) };
    expect(told).toEqual(names);
  });

  it('do not say that none is for everybody, when older ones were not read', async () => {
    const beta = [tag('v1.0.0-beta.9', 9)];
    expect(await from([], beta, {}, 2).versions()).toMatchObject({ allNotKnown: true });
    expect(await from([], beta, {}, 1).versions()).not.toHaveProperty('allNotKnown');
    const both = [...beta, tag('v0.9.0', 8)];
    expect(await from([], both, {}, 3).versions()).not.toHaveProperty('allNotKnown');
  });
});
