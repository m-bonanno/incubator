import type { Asked, ChangedFile, Proposed } from '@monster-oven/core';
import {
  answered,
  checksRule,
  issueReply,
  mergedReply,
  mineOf,
  pullReply,
  pullRequestRule,
  repository,
  SHA,
  withNext,
  type MadeUp,
  type MadeUpIssue,
  type MadeUpMerged,
  type MadeUpPull,
} from '../../../engine/src/fixtures/made-up-github.ts';
import type { Closed, Created, Gives, Merged, Scenario } from '../stand-in/make.ts';

// The made-up GitHub and the made-up Claude of an app that a session tries as a person. What a
// change needs to be tried and is not here is added here.

const RELEASE = '.github/workflows/release.yml';
const passed = [answered('Tests'), answered('Build')];
const PULLS: readonly (MadeUpPull & { readonly number: number })[] = [
  { ...{ number: 200, title: 'Close the door', checks: passed, closes: [100] } },
  {
    ...{ number: 199, title: 'One comma' },
    checks: [answered('Tests', 'FAILURE'), answered('Build')],
  },
  {
    ...{ number: 198, title: 'Half a map', draft: true },
    checks: [answered('Tests', 'IN_PROGRESS')],
  },
  {
    // By who uses the app: only the approval of somebody else is missing.
    ...{ number: 197, title: 'feat: write to a neighbour first', mine: true, files: 4 },
    ...{ checks: [answered('Tests'), answered('Build', 'SKIPPED')], commit: 'b'.repeat(40) },
    ...{ review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED', closes: [98] },
    body: '## What\n\nA first letter to somebody who lives near.\n\nNot tried: on a phone.',
  },
];

const SHOP: MadeUp = {
  ...{ id: 7, name: 'acme/seed-swap', ways: ['squash'] },
  branches: {
    main: {
      rules: [
        checksRule(['Tests', 'Build']),
        pullRequestRule({ required_approving_review_count: 1 }),
      ],
      ...{ bypass: 'always', root: ['.releaserc.json'] },
      workflows: {
        'release.yml':
          'name: Release\non:\n  push:\n    branches: [main]\njobs:\n  release:\n    steps:\n      - run: npx semantic-release\n',
      },
      scripts: { dev: 'made-up-dev', lint: 'made-up-lint', test: 'made-up-test' },
    },
  },
};
const SITE: MadeUp = { id: 9, name: 'acme/garden-site', ways: ['squash', 'merge', 'rebase'] };

export interface Issue extends Created, Pick<MadeUpIssue, 'closedBy'> {
  readonly mine?: boolean;
  readonly author?: string;
}
const ISSUES: readonly Issue[] = [
  {
    number: 100,
    title: 'The door does not close when it rains',
    body: '## What\n\nThe door stays open.\n\n## Done when\n\n- [ ] It closes',
  },
  {
    ...{ number: 99, title: 'Add a map of the neighbours', body: 'Show who is near.' },
    ...{ mine: false, author: 'somebody' },
  },
  { number: 98, title: 'The price shows two commas', body: 'It should be one.' },
  {
    number: 97,
    title:
      'A very long title that somebody wrote without thinking of who has to read it on a small screen in the morning',
    body: '',
  },
];
const PAGE: Issue = { number: 100, title: 'Write the opening hours', body: 'From nine to five.' };

/** One repository with these issues open, each with its own number. */
function withIssues(one: MadeUp, issues: readonly Issue[]): Scenario {
  const replies = withNext(repository(one), one.id, issues);
  const open = replies[`open R_${String(one.id)}`] as {
    body: { data: { node: { issues: object } } };
  };
  const nodes = issues.map(({ number, title, mine = true }) => ({
    ...{ number, title, viewerDidAuthor: mine },
    url: `https://github.com/${one.name ?? ''}/issues/${String(number)}`,
  }));
  open.body.data.node.issues = { totalCount: nodes.length, nodes };
  return {
    ...replies,
    ...Object.fromEntries(
      issues.flatMap((issue) => Object.entries(issueReply(one.id, issue.number, issue))),
    ),
  };
}

const BEFORE: MadeUpMerged = {
  ...{ number: 150, title: 'fix: the first one', commit: '1'.repeat(40) },
  ...{ at: '2027-01-01T08:00:00Z', runs: [{ path: RELEASE }] },
};
/** How long a release takes. The app reads it at its next minute. */
const RELEASE_MS = 30_000;

/** The pull requests, and what was merged with its release: every one brings out a beta. */
function withPulls(merged: readonly Merged[]): Scenario {
  const list = merged.map(({ number, made, at }, place): MadeUpMerged => {
    const { title = '', mine = false } = PULLS.find((one) => one.number === number) ?? {};
    const word = Date.now() - at < RELEASE_MS ? 'IN_PROGRESS' : 'SUCCESS';
    return {
      ...{ number, title, mine, commit: made, at: new Date(at).toISOString() },
      runs: [{ path: RELEASE, word, number: merged.length - place }],
    };
  });
  const tags = list.flatMap(({ commit, at, runs = [] }, place) =>
    runs.some(({ word }) => word === 'SUCCESS')
      ? [{ name: `v1.0.0-beta.${String(merged.length - place + 1)}`, commit, at, out: at }]
      : [],
  );
  const first = { name: 'v1.0.0-beta.1', commit: BEFORE.commit, at: BEFORE.at, out: BEFORE.at };
  return {
    ...mergedReply(SHOP, 'main', [...list, BEFORE], [...tags, first]),
    ...Object.fromEntries(
      PULLS.flatMap((pull): [string, Scenario[string]][] => {
        const at = `repositories/7/pulls/${String(pull.number)}`;
        const state = merged.some(({ number }) => number === pull.number) ? 'MERGED' : 'OPEN';
        return [
          ...Object.entries(pullReply(SHOP, pull.number, { ...pull, state })),
          ...[at, `${at}/merge-async`].map((one): [string, Scenario[string]] => [
            one,
            { merges: true },
          ]),
        ];
      }),
    ),
  };
}

/** GitHub with the issues that were created, all in the first repository, and those rewritten. */
export function gitHub(
  created: readonly Created[],
  rewritten: readonly Created[],
  merged: readonly Merged[],
): Scenario {
  const isMerged = (pull: { readonly number: number }) =>
    merged.some(({ number }) => number === pull.number);
  const pulls = PULLS.filter((pull) => !isMerged(pull));
  const closing = (issue: number, from: typeof PULLS) =>
    from.filter(({ closes = [] }) => closes.includes(issue)).map(({ number }) => ({ number }));
  const issues = [...created, ...ISSUES]
    .filter(({ number }) => closing(number, PULLS.filter(isMerged)).length === 0)
    .map((one) => ({
      ...one,
      ...rewritten.find(({ number }) => number === one.number),
      closedBy: closing(one.number, pulls),
    }));
  const source = { body: { made: 'up' } };
  return {
    mine: mineOf(SHOP, SITE),
    ...withIssues({ ...SHOP, open: { pulls } }, issues),
    ...withPulls(merged),
    ...withIssues(SITE, [PAGE]),
    ...Object.fromEntries(
      [SHOP, SITE].flatMap(({ id }) =>
        ['main', SHA].map((of) => [`repositories/${String(id)}/tarball/${of}`, source]),
      ),
    ),
    'repositories/7/issues': { issues: true },
  };
}

const title = 'Seeds between neighbours';
const ask = (question: string, ...labels: string[]): Asked => ({
  ...{ title, question, why: 'Less to build first.' },
  options: labels.map((label) => ({ label, description: 'Made-up reason.' })),
});
const proposed: Proposed = {
  ...{ title, existing: [], none: '' },
  issues: [
    { title: 'A list of the seeds to offer', body: 'Who has too many writes them.', after: [] },
    { title: 'Invite a neighbour with a link', body: 'After #{1}.\n\n- [ ] It ends', after: [1] },
  ],
};
/** What Claude gives for each idea, whatever is answered. */
export const INTERVIEW: readonly (Asked | Proposed)[] = [
  ask('Who can see the seeds?', 'Only who you invite', 'Who lives near', 'Everybody'),
  ask('Is anything paid?', 'No, it is a swap'),
  proposed,
];

const lines = (many: number, line: string) => Array.from({ length: many }, () => line).join('\n');
const file = (path: string, added = 3, removed = 1): ChangedFile => ({
  ...{ path, is: removed === 0 ? 'new' : 'changed', added, removed },
  lines: [
    `@@ -1,${String(removed)} +1,${String(added)} @@`,
    ...(removed === 0 ? [] : [lines(removed, '-the door as it was')]),
    lines(added, '+the door <b>closed</b>'),
  ].join('\n'),
});
/** What an issue at work has in its copy. Another number is another content. */
const has = (n: number, ...files: readonly ChangedFile[]) => ({
  change: { tree: String(n).repeat(40), files },
});
const DOOR = [file('src/door.test.ts', 9), file('src/door.ts')];
const answers = (words: string, notTried = ''): Extract<Gives, { answer: object }> => ({
  answer: { words, notTried, notTriedInPull: notTried },
});
const fixed = { where: 'src/bell.ts:4', serious: false, is: 'fixed' } as const;
/**
 * What Claude does of an issue, whichever it is. What the person asks for makes the work large: one
 * check is red the first time, and the second reading puts something right.
 */
export const AT_WORK: Closed = {
  ...{ trialMs: 1_500, forEach: true },
  work: {
    '1.1': [has(1, file('src/door.test.ts', 9))],
    '1.2': [has(2, ...DOOR)],
    '1.4': [
      { ...has(3, ...DOOR, file('src/bell.ts', 420, 0)), ...answers('A bell rings.') },
      {
        ...has(4, ...DOOR, file('src/bell.ts', 440, 0)),
        ...answers('A bell rings when the door stays open.', 'How loud the bell is'),
      },
    ],
  },
  red: { ['1'.repeat(40)]: ['test'], ['3'.repeat(40)]: ['lint'] },
  others: {
    review: [
      { findings: [], notTried: '' },
      {
        findings: [{ ...fixed, what: 'The bell never stopped', why: 'It does now' }],
        notTried: '',
      },
    ],
  },
};
