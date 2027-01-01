import type { Asked, Proposed } from '@monster-oven/core';
import {
  answered,
  checksRule,
  issueReply,
  mineOf,
  repository,
  SHA,
  withNext,
  type MadeUp,
} from '../../../engine/src/fixtures/made-up-github.ts';
import type { Created, Scenario } from '../stand-in/make.ts';

// The made-up GitHub and the made-up Claude of an app that a session tries as a person. What a
// change needs to be tried and is not here is added here.

const SHOP: MadeUp = {
  ...{ id: 7, name: 'acme/seed-swap', ways: ['squash'] },
  branches: {
    main: {
      rules: [checksRule(['Tests', 'Build'])],
      scripts: { dev: 'made-up-dev', lint: 'made-up-lint', test: 'made-up-test' },
    },
  },
  open: {
    pulls: [
      { title: 'Close the door', checks: [answered('Tests'), answered('Build')], closes: [100] },
      { title: 'One comma', checks: [answered('Tests', 'FAILURE'), answered('Build')] },
      { title: 'Half a map', checks: [answered('Tests', 'IN_PROGRESS')], draft: true },
    ],
  },
};
const SITE: MadeUp = { id: 9, name: 'acme/garden-site', ways: ['merge'] };

export interface Issue extends Created {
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
  const nodes = issues.map(({ number, title }) => ({
    ...{ number, title },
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

/** GitHub with the issues that were created, all in the first repository, and those rewritten. */
export function gitHub(created: readonly Created[], rewritten: readonly Created[]): Scenario {
  const issues = [...created, ...ISSUES].map((one) => ({
    ...one,
    ...rewritten.find(({ number }) => number === one.number),
  }));
  const source = { body: { made: 'up' } };
  return {
    mine: mineOf(SHOP, SITE),
    ...withIssues(SHOP, issues),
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
/** Two questions and two issues, whatever is answered, for ten ideas one after the other. */
export const INTERVIEWS: readonly (Asked | Proposed)[] = Array.from({ length: 10 }, () => [
  ask('Who can see the seeds?', 'Only who you invite', 'Who lives near', 'Everybody'),
  ask('Is anything paid?', 'No, it is a swap'),
  proposed,
]).flat();
