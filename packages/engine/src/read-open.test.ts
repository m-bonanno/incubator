import { describe, expect, it } from 'vitest';
import {
  answered,
  NOT_FOUND,
  pullReply,
  repository,
  SHA,
  withNext,
  type MadeUpOpen,
  type MadeUpPull,
  type Replies,
} from './fixtures/made-up-github.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { readOpen, readPull } from './read-open.ts';

const IDS = { id: 7, nodeId: 'R_7' };
const read = async (replies: Replies) => (await readOpen(pretendGh(replies), IDS)).answer;
const told = (open: MadeUpOpen) => read(repository({ id: 7, name: 'acme/made-up-shop', open }));
const pull = async (one: Partial<MadeUpPull>) => {
  const { pulls } = await told({ pulls: [{ title: 'made up', ...one }] });
  return pulls.list[0];
};

/** The reply with what `change` makes of it. */
function changed(open: MadeUpOpen, change: (body: never) => void): Replies {
  const replies = structuredClone(repository({ id: 7, open })) as Record<string, { body: object }>;
  change(replies['open R_7']?.body as never);
  return replies;
}

describe('what is open in a repository', () => {
  it('has the issues and the pull requests, with how many there are', async () => {
    const answer = await told({
      issues: ['Second <b>issue</b>', { title: 'First issue', mine: false }],
      totalIssues: 118,
      pulls: [{ title: 'Update a tool', author: 'dependabot', draft: true, base: 'dev' }],
    });
    expect(answer.name).toBe('acme/made-up-shop');
    expect(answer.account).toBe('made-up-person');
    expect(answer.issues).toEqual({
      total: 118,
      list: [
        {
          number: 100,
          title: 'Second <b>issue</b>',
          url: 'https://github.com/acme/made-up-shop/issues/100',
          mine: true,
        },
        { number: 99, title: 'First issue', url: 'https://github.com/acme/made-up-shop/issues/99' },
      ],
    });
    expect(answer.pulls).toEqual({
      total: 1,
      list: [
        {
          number: 200,
          title: 'Update a tool',
          url: 'https://github.com/acme/made-up-shop/pull/200',
          author: 'dependabot',
          commit: SHA,
          draft: true,
          conflict: 'no',
          base: 'dev',
          merge: 'allowed',
          checks: { list: [], whole: true, merge: 'none' },
        },
      ],
    });
  });

  it('has none when there is none', async () => {
    const answer = await told({});
    expect([answer.issues, answer.pulls]).toEqual([
      { total: 0, list: [] },
      { total: 0, list: [] },
    ]);
  });

  it('has no author when the account was deleted', async () => {
    expect(await pull({ author: null })).not.toHaveProperty('author');
  });

  it.each([
    ['MERGEABLE', 'no', 'none'],
    ['CONFLICTING', 'yes', 'none'],
    ['UNKNOWN', 'not known yet', 'not ready'],
  ] as const)('tells of a pull request that is %s', async (mergeable, conflict, merge) => {
    expect(await pull({ mergeable })).toMatchObject({ conflict, checks: { merge } });
  });
});

describe('what a pull request needs to be merged', () => {
  it.each([
    ['CLEAN', 'allowed'],
    ['HAS_HOOKS', 'allowed'],
    ['UNSTABLE', 'allowed'],
    ['BEHIND', 'behind'],
    ['BLOCKED', 'blocked'],
    ['UNKNOWN', 'not known yet'],
    ['A_NEW_WORD', 'not known yet'],
  ])('is read when GitHub says %s', async (mergeState, merge) => {
    expect(await pull({ mergeState })).toMatchObject({ merge });
  });

  it.each<[Partial<MadeUpPull>, string]>([
    [{ review: 'REVIEW_REQUIRED' }, 'yours missing'],
    [{ review: 'REVIEW_REQUIRED', mine: true }, 'another missing'],
    [{ review: 'REVIEW_REQUIRED', approvedByMe: true }, 'another missing'],
    [{ review: 'CHANGES_REQUESTED', mine: true }, 'changes asked'],
  ])('has the approval that is missing: %o', async (one, review) => {
    expect(await pull(one)).toMatchObject({ review });
  });

  it('has none missing when it was approved, or when none is asked for', async () => {
    for (const one of [{ review: 'APPROVED' }, {}] as const)
      expect(await pull(one)).not.toHaveProperty('review');
  });
});

describe('the issues that a pull request closes', () => {
  it('are those of its own repository', async () => {
    expect(await pull({ closes: [12, { number: 13, of: 8 }, 14] })).toMatchObject({
      closes: [12, 14],
    });
    expect(await pull({ closes: [{ number: 13, of: 8 }] })).not.toHaveProperty('closes');
  });

  it('are those that are still open: GitHub names one that another has closed too', async () => {
    expect(await pull({ closes: [12, { number: 13, open: false }] })).toMatchObject({
      closes: [12],
    });
  });

  it('do not hide its checks when one cannot be read', async () => {
    const replies = changed(
      { pulls: [{ title: 'made up', closes: [12], checks: [answered('Tests')] }] },
      (body: { errors?: object[] }) => {
        const path = ['node', 'pullRequests', 'nodes', 0, 'closingIssuesReferences', 'nodes', 0];
        body.errors = [{ type: 'FORBIDDEN', path }];
      },
    );
    expect((await read(replies)).pulls.list[0]).toMatchObject({
      checks: { list: [{ name: 'Tests' }] },
    });
  });
});

describe('the answers on a pull request', () => {
  it.each([
    ['SUCCESS', 'passed'],
    ['NEUTRAL', 'passed'],
    ['SKIPPED', 'skipped'],
    ['FAILURE', 'failed'],
    ['CANCELLED', 'failed'],
    ['TIMED_OUT', 'failed'],
    ['ACTION_REQUIRED', 'failed'],
    ['STALE', 'failed'],
    ['STARTUP_FAILURE', 'failed'],
    ['A_NEW_WORD', 'failed'],
    ['IN_PROGRESS', 'pending'],
    ['QUEUED', 'pending'],
  ])('has a check that says %s as %s', async (word, result) => {
    const one = await pull({ checks: [answered('Tests', word, { number: 4 })] });
    expect(one?.checks?.list).toEqual([
      {
        name: 'Tests',
        app: 15368,
        run: { workflow: 1, event: 'pull_request', number: 4 },
        result,
        word,
      },
    ]);
  });

  it.each([
    ['SUCCESS', 'passed'],
    ['FAILURE', 'failed'],
    ['ERROR', 'failed'],
    ['PENDING', 'pending'],
    ['EXPECTED', 'pending'],
    ['A_NEW_WORD', 'pending'],
  ])('has a commit status that says %s as %s', async (state, result) => {
    const one = await pull({ checks: [{ __typename: 'StatusContext', context: 'Site', state }] });
    expect(one?.checks?.list).toEqual([{ name: 'Site', result, word: state }]);
  });

  it('has the check of an App, with no run', async () => {
    const checkSuite = { app: { databaseId: 9 }, workflowRun: null };
    const one = await pull({ checks: [{ ...answered('Scan'), checkSuite }] });
    expect(one?.checks?.list).toEqual([
      { name: 'Scan', app: 9, result: 'passed', word: 'SUCCESS' },
    ]);
  });

  it('is not whole when GitHub has more', async () => {
    const one = await pull({ checks: [answered('Tests')], totalChecks: 101 });
    expect(one?.checks?.whole).toBe(false);
  });

  it('is not whole when GitHub gives nothing in place of one', async () => {
    const one = await pull({ checks: [answered('Tests'), null as unknown as object] });
    expect(one?.checks).toMatchObject({ list: [{ name: 'Tests' }], whole: false });
  });

  it('says that the test merge has checks of its own', async () => {
    expect((await pull({ mergeChecks: true }))?.checks?.merge).toBe('has checks');
  });

  it('is not read for the one alone of which GitHub gives an error', async () => {
    const pulls = [{ title: 'one' }, { title: 'two' }];
    const answer = await read(
      changed({ pulls }, (body: { errors?: object[] }) => {
        body.errors = [
          { type: 'FORBIDDEN', path: ['node', 'pullRequests', 'nodes', 1, 'commits'] },
        ];
      }),
    );
    expect(answer.pulls.list.map(({ checks }) => checks !== undefined)).toEqual([true, false]);
  });

  it('leaves out a pull request that GitHub does not give, and still counts it', async () => {
    const answer = await read(
      changed(
        { pulls: [{ title: 'one' }, { title: 'two' }] },
        (body: { data: { node: { pullRequests: { nodes: unknown[] } } }; errors?: object[] }) => {
          body.data.node.pullRequests.nodes[0] = null;
          body.errors = [{ path: ['node', 'pullRequests', 'nodes', 0] }];
        },
      ),
    );
    expect(answer.pulls.total).toBe(2);
    expect(answer.pulls.list.map(({ title }) => title)).toEqual(['two']);
  });
});

describe('the issues that wait, in the same read', () => {
  const ASKED = ['I_7_1', 'I_7_2', 'I_7_3', 'I_7_4'];
  const next = async (replies: Replies, asked = ASKED) =>
    (await readOpen(pretendGh(replies), IDS, asked)).next;
  const shop = repository({ id: 7 });

  it('are as they are now, and gone when they are closed or moved', async () => {
    const replies = withNext(shop, 7, [
      { number: 1, title: 'One', body: 'a\r\nb' },
      { number: 2, open: false },
      { number: 3, movedTo: 8 },
    ]);
    expect(await next(replies, ASKED.slice(0, 3))).toEqual([
      { nodeId: 'I_7_1', is: 'open', title: 'One', body: 'a\nb' },
      { nodeId: 'I_7_2', is: 'gone' },
      { nodeId: 'I_7_3', is: 'gone' },
    ]);
  });

  it('have the open pull requests that close them', async () => {
    const pulls = [
      { title: 'two', closes: [1, { number: 2, of: 8 }] },
      { title: 'one', closes: [1] },
    ];
    const one = repository({ id: 7, open: { pulls } });
    const told = await next(withNext(one, 7, [{ number: 1 }, { number: 2 }]), ASKED.slice(0, 2));
    expect(told).toMatchObject([{ closedBy: [200, 199] }, { nodeId: 'I_7_2' }]);
    expect(told[1]).not.toHaveProperty('closedBy');
  });

  it('are gone when GitHub says so, and nothing is said of any other that it does not give', async () => {
    const name = 'open R_7';
    const { data } = shop[name]?.body as { data: object };
    const errors = [
      { type: 'NOT_FOUND', path: ['nodes', 1] },
      { type: 'FORBIDDEN', path: ['nodes', 2] },
    ];
    const body = { data: { ...data, nodes: [null, null, null, null] }, errors };
    expect(await next({ [name]: { body } })).toEqual([{ nodeId: 'I_7_2', is: 'gone' }]);
  });

  it('are asked for by the ids alone', async () => {
    const gh = pretendGh(shop);
    await readOpen(gh, IDS, ['I_7_1']);
    const { variables } = JSON.parse(gh.ask.mock.calls[0]?.[0].input ?? '') as {
      variables: object;
    };
    expect(variables).toEqual({ id: 'R_7', next: ['I_7_1'] });
  });
});

describe('a read that fails', () => {
  it.each<[string, Replies, string]>([
    ['the repository is not there', { open: NOT_FOUND }, 'not found'],
    [
      'the number is that of another one',
      { open: repository({ id: 8 })['open R_8'] ?? NOT_FOUND },
      'not found',
    ],
    [
      'GitHub gives an error on something else',
      changed({}, (body: { errors?: object[] }) => {
        body.errors = [{ type: 'FORBIDDEN', path: ['node', 'issues'] }];
      }),
      'unexpected',
    ],
  ])('when %s', async (_, replies, kind) => {
    await expect(read(replies)).rejects.toMatchObject({ kind });
  });
});

describe('what a read costs', () => {
  it('is what GitHub says, with what is left', async () => {
    const replies = changed({}, (body: { data: { rateLimit?: object } }) => {
      body.data.rateLimit = {
        cost: 2,
        remaining: 4000,
        limit: 5000,
        resetAt: '2026-12-31T18:00:00Z',
      };
    });
    expect((await readOpen(pretendGh(replies), IDS)).rate).toEqual({
      cost: 2,
      remaining: 4000,
      limit: 5000,
      resetsAt: Date.UTC(2026, 11, 31, 18),
    });
  });

  it('is not there when GitHub does not say it', async () => {
    expect((await readOpen(pretendGh(repository({ id: 7 })), IDS)).rate).toBeUndefined();
  });
});

describe('a pull request that is asked for alone', () => {
  const of = (change: Parameters<typeof pullReply>[2]) =>
    readPull(pretendGh(pullReply({ id: 7 }, 12, change)), IDS, 12);

  it('has all of one in the list, its last commit and the title of its merge', async () => {
    const commit = 'b'.repeat(40);
    expect(await of({ title: 'fix: made up', commit, checks: [answered('Tests')] })).toMatchObject({
      ...{ number: 12, title: 'fix: made up', commit, is: 'open', merge: 'allowed' },
      ...{ headline: 'fix: made up (#12)', account: 'made-up-person' },
      checks: { list: [{ name: 'Tests', result: 'passed' }], whole: true },
    });
  });

  it('has what there is to read of it', async () => {
    const pull = {
      ...{ title: 'made up', body: 'One\r\ntwo', files: 7, at: '2027-01-01T14:20:00Z', mine: true },
      closes: [44, { number: 3, of: 8 }],
    };
    expect(await of(pull)).toMatchObject({
      ...{ body: 'One\ntwo', files: 7, changedAt: Date.UTC(2027, 0, 1, 14, 20), mine: true },
      ...{ closes: [44], closing: [{ number: 44, title: 'Made-up issue 44' }] },
    });
    expect(await of({ title: 'made up' })).not.toHaveProperty('mine');
  });

  it('can be closed, or merged', async () => {
    expect(await of({ title: 'made up', state: 'CLOSED' })).toMatchObject({ is: 'closed' });
    expect(await of({ title: 'made up', state: 'MERGED' })).toMatchObject({ is: 'merged' });
  });

  it('is not one of another repository, nor one that is not there', async () => {
    const other = pullReply({ id: 8 }, 12, { title: 'made up' })['pull R_8 12'] ?? { body: {} };
    await expect(readPull(pretendGh({ 'pull R_7 12': other }), IDS, 12)).rejects.toMatchObject({
      kind: 'not found',
    });
    await expect(readPull(pretendGh(), IDS, 12)).rejects.toMatchObject({ kind: 'not found' });
  });
});
