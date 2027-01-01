import type { Facts } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import {
  checkRun,
  checksRule,
  classic,
  classicChecks,
  classicReviews,
  HIDDEN,
  NOT_OFFERED,
  pullRequestRule,
  repository,
  rule,
  type Branch,
  type MadeUp,
} from './fixtures/made-up-github.ts';
import { pretendGh } from './fixtures/pretend-gh.ts';
import { readBranches, readProfile, readSeen } from './read-profile.ts';

const SHOP = { id: 7, nodeId: 'R_7' };

async function read(branch: Branch, change: Partial<MadeUp> = {}): Promise<Facts> {
  const gh = pretendGh(repository({ id: 7, branches: { main: branch }, ...change }));
  return (await readProfile(gh, SHOP, 'main')).facts;
}

const names = (facts: Facts) => facts.checks.list.map(({ name }) => name);

describe('the protection of a branch', () => {
  const rules = [checksRule(['Rule']), pullRequestRule({ required_approving_review_count: 2 })];
  const own = {
    enabled: true,
    required_status_checks: { checks: [{ context: 'Own', app_id: 9 }], contexts: ['Own'] },
  };
  const strange = { status: 418, body: { message: 'made up' } };

  it.each<[string, Branch, Facts['protection'], string[], boolean]>([
    [
      'is not offered, to an administrator',
      { classic: NOT_OFFERED, rules: NOT_OFFERED },
      'not offered',
      [],
      true,
    ],
    [
      'is not offered, to another',
      { classic: HIDDEN, rules: NOT_OFFERED, own },
      'not offered',
      [],
      true,
    ],
    [
      'is of both',
      { classic: classic(classicChecks(['Classic'])), rules },
      'some',
      ['Classic', 'Rule'],
      true,
    ],
    ['is of the rules alone', { rules }, 'some', ['Rule'], true],
    ['is none', {}, 'none', [], true],
    [
      'is of the rules alone, to who is no administrator',
      { classic: HIDDEN, rules },
      'some',
      ['Rule'],
      true,
    ],
    ['is none, to who is no administrator', { classic: HIDDEN }, 'none', [], true],
    [
      'is partly hidden',
      { classic: HIDDEN, rules, own, updateRule: {} },
      'partly hidden',
      ['Rule', 'Own'],
      true,
    ],
    [
      'is unknown, with the classic one told',
      { classic: classic(classicChecks(['Classic'])), rules: strange },
      'unknown',
      ['Classic'],
      false,
    ],
    ['is unknown, with the rules told', { classic: strange, rules }, 'unknown', ['Rule'], false],
    ['is unknown, with none told', { classic: strange, rules: strange }, 'unknown', [], false],
    [
      'is unknown, when a refusal speaks of something else',
      { rules: { status: 403, body: { message: 'made up' } } },
      'unknown',
      [],
      false,
    ],
    [
      'is unknown, when a 404 speaks of something else',
      { classic: { status: 404, body: { message: 'made up' } } },
      'unknown',
      [],
      false,
    ],
    [
      'is unknown, when the branch does not say if it is on',
      { classic: HIDDEN, own: {} },
      'unknown',
      [],
      false,
    ],
  ])('%s', async (_, branch, protection, checks, whole) => {
    const facts = await read(branch);
    expect(facts.protection).toBe(protection);
    expect(names(facts)).toEqual(checks);
    expect([facts.checks.whole, facts.ways.whole, facts.approvals.whole]).toEqual([
      whole,
      whole,
      whole,
    ]);
    expect(facts.unhandled.whole).toBe(whole && protection !== 'partly hidden');
    expect(facts.ways.list).toEqual(['squash', 'merge']);
  });

  it('does not say what is hidden when GitHub tells it in no other answer', async () => {
    const facts = await read({ classic: HIDDEN, rules, own, updateRule: null });
    expect(facts.approvals.whole).toBe(false);
    expect(facts.ways.whole).toBe(false);
    expect(names(facts)).toEqual(['Rule', 'Own']);
    expect(facts.checks.whole).toBe(true);
  });

  it('has once a check that a ruleset asks of one App, when GitHub names it again', async () => {
    const facts = await read({
      classic: HIDDEN,
      rules: [checksRule(['Rule'])],
      own,
      updateRule: { requiredStatusCheckContexts: ['Rule', 'Own', 'Other'] },
    });
    expect(facts.checks.list).toEqual([
      { name: 'Rule', app: 15368 },
      expect.objectContaining({ name: 'Own' }),
      { name: 'Other' },
    ]);
  });

  it('is unknown when a second page of rules cannot be read, and whole when it can', async () => {
    const at = 'repositories/7/rules/branches/main?per_page=100&page=';
    const first = Array.from({ length: 100 }, () => rule('deletion'));
    const replies = repository({ id: 7 });
    const second = (reply: Branch['rules'] & { body: object }) =>
      readProfile(
        pretendGh({ ...replies, [`${at}1`]: { body: first }, [`${at}2`]: reply }),
        SHOP,
        'main',
      );
    expect((await second({ status: 418, body: {} })).facts.protection).toBe('unknown');
    const both = await second({ body: [checksRule(['Rule'])] });
    expect(names(both.facts)).toEqual(['Rule']);
  });
});

describe('each point, from both sources', () => {
  it('has the checks of both, the same name with another App apart', async () => {
    const facts = await read({
      classic: classic({
        required_status_checks: {
          strict: false,
          checks: [
            { context: 'Same', app_id: null },
            { context: 'Same', app_id: 15368 },
            { context: 'Any', app_id: -1 },
          ],
        },
      }),
      rules: [
        checksRule([], {
          required_status_checks: [{ context: 'Same', integration_id: 15368 }, { context: 'Any' }],
        }),
      ],
    });
    expect(facts.checks.list).toEqual([
      { name: 'Same' },
      { name: 'Same', app: 15368 },
      { name: 'Any' },
    ]);
  });

  it('has the highest number of approvals', async () => {
    const both = (one: number, other: number) =>
      read({
        classic: classic(classicReviews({ required_approving_review_count: one })),
        rules: [
          pullRequestRule({ required_approving_review_count: other }),
          pullRequestRule({ required_approving_review_count: 1 }),
        ],
      });
    expect((await both(3, 2)).approvals.count).toBe(3);
    expect((await both(0, 2)).approvals.count).toBe(2);
  });

  const approval = (change: object = {}) =>
    classic({ ...classicReviews({ required_approving_review_count: 1 }), ...change });
  const held = { enforce_admins: { enabled: true } };
  const rule1 = [pullRequestRule({ required_approving_review_count: 1 })];
  it.each<[string, Branch, string, boolean | undefined]>([
    ['its set of rules', { rules: rule1, bypass: 'pull_requests_only' }, 'ADMIN', true],
    ['its set of rules', { rules: rule1, bypass: 'always' }, 'WRITE', true],
    ['its set of rules', { rules: rule1, bypass: 'never' }, 'ADMIN', false],
    ['a word that is new', { rules: rule1, bypass: 'made_up' }, 'ADMIN', undefined],
    ['nothing', { rules: rule1 }, 'ADMIN', undefined],
    ['no rule on it', {}, 'ADMIN', undefined],
    ['another rule', { rules: [checksRule(['A'])], bypass: 'never' }, 'ADMIN', undefined],
    ['the classic protection', { classic: approval() }, 'ADMIN', true],
    ['the classic one, for administrators too', { classic: approval(held) }, 'ADMIN', false],
    ['the classic one, to another', { classic: approval() }, 'WRITE', undefined],
    ['one of the two', { classic: approval(), rules: rule1, bypass: 'never' }, 'ADMIN', false],
    ['both', { classic: approval(), rules: rule1, bypass: 'always' }, 'ADMIN', true],
  ])('may go round the approvals as is told by %s', async (_, branch, permission, may) => {
    const gh = pretendGh(repository({ id: 7, branches: { main: branch }, permission }));
    expect((await readProfile(gh, SHOP, 'main')).mayGoRound).toBe(may);
  });

  it('has to be up to date when either says so', async () => {
    const classicStrict = classic(classicChecks(['A'], { strict: true }));
    const ruleStrict = [checksRule(['A'], { strict_required_status_checks_policy: true })];
    expect((await read({ classic: classicStrict })).upToDate).toEqual({ told: true, value: true });
    expect((await read({ rules: ruleStrict })).upToDate).toEqual({ told: true, value: true });
    expect((await read({})).upToDate).toEqual({ told: true, value: false });
    const own = { enabled: true };
    expect((await read({ classic: HIDDEN, own })).upToDate).toEqual({ told: false });
    expect((await read({ classic: HIDDEN, own, rules: ruleStrict })).upToDate).toEqual({
      told: true,
      value: true,
    });
    expect((await read({ rules: NOT_OFFERED })).upToDate).toEqual({ told: true, value: false });
  });

  it.each<[string, Branch]>([
    [
      'the classic protection',
      { classic: classic({ required_linear_history: { enabled: true } }) },
    ],
    ['a rule', { rules: [rule('required_linear_history')] }],
    [
      'the rule told to who is no administrator',
      { classic: HIDDEN, own: { enabled: true }, updateRule: { requiresLinearHistory: true } },
    ],
  ])('has no merge commit with the linear history of %s', async (_, branch) => {
    expect((await read(branch)).ways.list).toEqual(['squash']);
    expect((await read(branch, { ways: ['merge'] })).ways.list).toEqual([]);
    expect((await read(branch)).unhandled.list).toEqual([]);
  });

  it('has the ways that every rule allows, of those of the repository', async () => {
    const facts = await read(
      {
        rules: [
          pullRequestRule({ allowed_merge_methods: ['merge', 'squash'] }),
          pullRequestRule({ allowed_merge_methods: ['squash', 'rebase'] }),
          rule('pull_request', { required_approving_review_count: 0 }),
        ],
      },
      { ways: ['squash', 'merge', 'rebase'] },
    );
    expect(facts.ways).toEqual({ list: ['squash'], whole: true });
  });

  it('has what the account can do', async () => {
    const as = async (permission: string) => (await read({}, { permission })).account;
    expect(await as('ADMIN')).toBe('administrator');
    expect(await as('MAINTAIN')).toBe('write');
    expect(await as('WRITE')).toBe('write');
    expect(await as('TRIAGE')).toBe('none');
  });

  it('has what is told to who is no administrator', async () => {
    const facts = await read({
      classic: HIDDEN,
      own: {
        enabled: true,
        required_status_checks: { checks: [{ context: 'A', app_id: 9 }], contexts: ['A'] },
      },
      updateRule: {
        requiredApprovingReviewCount: 1,
        requiresCodeOwnerReviews: true,
        requiresConversationResolution: true,
        requiresSignatures: true,
        requiresLinearHistory: false,
        requiredStatusCheckContexts: ['A', 'B'],
      },
    });
    expect(facts.checks.list).toEqual([{ name: 'A', app: 9 }, { name: 'B' }]);
    expect(facts.approvals).toEqual({ count: 1, whole: true });
    expect(facts.unhandled).toEqual({
      whole: false,
      list: [
        {
          source: 'classic',
          rule: 'required_pull_request_reviews',
          setting: 'require_code_owner_reviews',
          value: true,
        },
        { source: 'classic', rule: 'required_conversation_resolution', value: true },
        { source: 'classic', rule: 'required_signatures', value: true },
      ],
    });
  });
});

describe('what is present and not handled', () => {
  it('is nothing when all is off, or does not bear on a merge', async () => {
    const quiet = classic({
      ...classicChecks(['A']),
      ...classicReviews({ made_up: '', made_up_too: [], made_up_url: 'https://example.com' }),
      allow_force_pushes: { enabled: true },
      allow_deletions: { enabled: true },
      allow_fork_syncing: { enabled: true },
      block_creations: { enabled: true },
    });
    const facts = await read({ classic: quiet, rules: [checksRule(['A']), pullRequestRule()] });
    expect(facts.unhandled).toEqual({ list: [], whole: true });
  });

  it('is each rule with no point, with its settings', async () => {
    const queue = { merge_method: 'SQUASH', made_up_url: 'https://example.com' };
    const facts = await read({
      rules: [rule('merge_queue', queue), rule('deletion'), { ...rule('deletion'), ruleset_id: 2 }],
    });
    expect(facts.unhandled.list).toEqual([
      { source: 'ruleset', rule: 'merge_queue', value: { merge_method: 'SQUASH' } },
      { source: 'ruleset', rule: 'deletion' },
    ]);
  });

  it('is each setting that is on, also one that Monster Oven does not know', async () => {
    const facts = await read({
      classic: classic({
        ...classicReviews({ dismiss_stale_reviews: true, made_up: 3 }),
        enforce_admins: { url: 'https://api.github.com/made-up', enabled: true },
        made_up_setting: { enabled: true, level: 2 },
        restrictions: {
          url: 'https://api.github.com/made-up',
          users: [{ login: 'made-up', html_url: 'x' }],
        },
      }),
      rules: [
        pullRequestRule({ dismiss_stale_reviews_on_push: true, made_up: 'x' }),
        checksRule(['A'], { made_up: true }),
      ],
    });
    const { list } = facts.unhandled;
    expect(list).toHaveLength(8);
    expect(list).toEqual(
      expect.arrayContaining([
        {
          source: 'classic',
          rule: 'required_pull_request_reviews',
          setting: 'dismiss_stale_reviews',
          value: true,
        },
        { source: 'classic', rule: 'required_pull_request_reviews', setting: 'made_up', value: 3 },
        { source: 'classic', rule: 'enforce_admins', value: true },
        { source: 'classic', rule: 'made_up_setting', value: { enabled: true, level: 2 } },
        { source: 'classic', rule: 'restrictions', value: { users: [{ login: 'made-up' }] } },
        {
          source: 'ruleset',
          rule: 'pull_request',
          setting: 'dismiss_stale_reviews_on_push',
          value: true,
        },
        { source: 'ruleset', rule: 'pull_request', setting: 'made_up', value: 'x' },
        { source: 'ruleset', rule: 'required_status_checks', setting: 'made_up', value: true },
      ]),
    );
  });
});

describe('the base branch', () => {
  it('is there, with the default one beside it', async () => {
    const gh = pretendGh(
      repository({ id: 7, defaultBranch: 'next', branches: { main: {}, 'docs/a b': {} } }),
    );
    const { name, facts } = await readProfile(gh, SHOP, 'docs/a b');
    expect(name).toBe('acme/made-up-7');
    expect(facts.base).toEqual({ name: 'docs/a b', is: 'there' });
    expect(facts.defaultBranch).toBe('next');
  });

  it('is gone, and nothing is said of a protection', async () => {
    const { facts } = await readProfile(pretendGh(repository({ id: 7 })), SHOP, 'old');
    expect(facts).toMatchObject({
      base: { name: 'old', is: 'gone' },
      protection: 'unknown',
      checks: { list: [], whole: false },
      upToDate: { told: false },
      workflows: { told: false },
    });
  });

  it('is renamed, and nothing of the new one is taken for the old', async () => {
    const branches = { trunk: { rules: [checksRule(['A'])], workflows: { 'a.yml': 'on: push' } } };
    const gh = pretendGh(
      repository({ id: 7, defaultBranch: 'trunk', branches, renamed: { master: 'trunk' } }),
    );
    const { facts } = await readProfile(gh, SHOP, 'master');
    expect(facts).toMatchObject({
      base: { name: 'master', is: 'renamed', to: 'trunk' },
      protection: 'unknown',
      checks: { list: [], whole: false },
      workflows: { told: false },
    });
  });

  it('is not told by an answer that is neither', async () => {
    const gh = pretendGh({
      ...repository({ id: 7 }),
      'repositories/7/branches/main': { status: 418, body: {} },
    });
    await expect(readProfile(gh, SHOP, 'main')).rejects.toMatchObject({ kind: 'unexpected' });
  });
});

describe('a repository that is not found', () => {
  it('is said so, though the branch is a 404 too', async () => {
    await expect(readProfile(pretendGh(), SHOP, 'main')).rejects.toMatchObject({
      kind: 'not found',
    });
  });

  it('is said so when its organisation asks again for the single sign-on', async () => {
    const errors = [{ type: 'FORBIDDEN', extensions: { saml_failure: true }, message: 'made up' }];
    const gh = pretendGh({
      ...repository({ id: 7 }),
      'profile R_7 main': { body: { data: { node: null }, errors } },
    });
    await expect(readProfile(gh, SHOP, 'main')).rejects.toMatchObject({ kind: 'not found' });
  });

  it('is said so when another one answers in its place', async () => {
    const other = repository({ id: 8 })['profile R_8 main'];
    if (!other) throw new Error('No answer');
    const gh = pretendGh({ ...repository({ id: 7 }), 'profile R_7 main': other });
    await expect(readProfile(gh, SHOP, 'main')).rejects.toMatchObject({ kind: 'not found' });
  });

  it('is not what GitHub in trouble says', async () => {
    const trouble = { body: { data: { node: null }, errors: [{ message: 'made up' }] } };
    const gh = pretendGh({ ...repository({ id: 7 }), 'profile R_7 main': trouble });
    await expect(readProfile(gh, SHOP, 'main')).rejects.toMatchObject({ kind: 'unexpected' });
  });
});

describe('what makes a release', () => {
  const workflows = {
    'gates.yml': 'name: Gates\n# before a release\non: push',
    'release.yml': 'name: Release\non:\n  push:\n    branches: [main]',
    'README.md': 'how we release',
  };

  it('is told by the workflows of the branch, with what is turned off', async () => {
    const facts = await read({ workflows }, { off: ['.github/workflows/release.yml'] });
    expect(facts.workflows).toEqual({
      told: true,
      value: [
        {
          path: '.github/workflows/gates.yml',
          name: 'Gates',
          off: false,
          sign: false,
          afterMerge: true,
        },
        {
          path: '.github/workflows/release.yml',
          name: 'Release',
          off: true,
          sign: true,
          afterMerge: true,
        },
      ],
    });
  });

  it('has no workflow where GitHub has only its own', async () => {
    expect((await read({})).workflows).toEqual({ told: true, value: [] });
  });

  it('follows the list of the workflows to its last page', async () => {
    const at = 'repositories/7/actions/workflows?per_page=100&page=';
    const active = Array.from({ length: 100 }, (_, i) => ({ path: String(i), state: 'active' }));
    const last = [{ path: '.github/workflows/release.yml', state: 'disabled_inactivity' }];
    const gh = pretendGh({
      ...repository({ id: 7, branches: { main: { workflows } } }),
      [`${at}1`]: { body: { total_count: 101, workflows: active } },
      [`${at}2`]: { body: { total_count: 101, workflows: last } },
    });
    const { workflows: told } = (await readProfile(gh, SHOP, 'main')).facts;
    expect(told.told && told.value.map(({ off }) => off)).toEqual([false, true]);
  });

  it('is not told when it is not known what is turned off', async () => {
    const gh = pretendGh({
      ...repository({ id: 7, branches: { main: { workflows } } }),
      'repositories/7/actions/workflows?per_page=100&page=1': HIDDEN,
    });
    expect((await readProfile(gh, SHOP, 'main')).facts.workflows).toEqual({ told: false });
  });

  it('is told by the files of a tool, the tags and the releases', async () => {
    const tools = [
      '.releaserc',
      '.releaserc.json',
      'release.config.js',
      '.goreleaser.yml',
      '.goreleaser.yaml',
      '.release-it.json',
      'release-please-config.json',
      '.changeset',
    ];
    const root = [...tools, 'README.md', '.releaserc-old', 'release.md', 'my.goreleaser.yml'];
    const facts = await read({ root }, { tags: 2, releases: 1 });
    expect(facts).toMatchObject({ releaseFiles: tools, tags: 2, releases: 1 });
  });
});

describe('what is seen on the latest pull requests', () => {
  it('is every name but those that only the runs that do not count gave', async () => {
    const status = { __typename: 'StatusContext', context: 'made-up/status' };
    const gh = pretendGh(
      repository({
        id: 7,
        branches: {
          main: {
            seen: [
              [
                checkRun('Tests'),
                checkRun('Analyze (actions)', 'dynamic'),
                checkRun('CodeQL', null, 57789),
              ],
              [checkRun('Nightly', 'schedule'), checkRun('By hand', 'workflow_dispatch'), status],
              [checkRun('Tests', 'push'), checkRun('Nightly', 'push')],
              [],
            ],
          },
        },
      }),
    );
    expect(await readSeen(gh, SHOP, 'main')).toEqual({
      titles: Array(4).fill('fix: made-up words'),
      names: ['CodeQL', 'made-up/status', 'Nightly', 'Tests'],
      apps: { 15368: 'GitHub Actions', 57789: 'Made-up App' },
    });
  });

  it('is nothing where no check ever ran', async () => {
    const title = 'Made-up words';
    const none = { title, commits: { nodes: [{ commit: { statusCheckRollup: null } }] } };
    const body = {
      data: { node: { pullRequests: { nodes: [none, { title, commits: { nodes: [] } }] } } },
    };
    expect(await readSeen(pretendGh({ seenChecks: { body } }), SHOP, 'main')).toEqual({
      titles: [title, title],
      names: [],
      apps: {},
    });
  });
});

it('reads every branch, for the choice of the base', async () => {
  const page = (name: string, endCursor: string | null) => ({
    body: {
      data: {
        node: {
          refs: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes: [{ name }] },
        },
      },
    },
  });
  const gh = pretendGh({
    'branches R_7': page('a', 'made-up'),
    'branches R_7 made-up': page('b', null),
  });
  expect(await readBranches(gh, SHOP)).toEqual(['a', 'b']);
});
