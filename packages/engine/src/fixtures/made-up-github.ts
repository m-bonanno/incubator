// GitHub's answers, of the real shape and with made-up values, for the tests of the engine and for
// the stand-in for `gh` of the real app.

export interface Reply {
  readonly status?: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body: object;
}
export type Replies = Readonly<Record<string, Reply>>;

/** From the most precise name of a call to the least: each repository or branch can have its own. */
export function namesOf(args: readonly string[], input: string | undefined): string[] {
  if (args[1] !== 'graphql' || input === undefined) return [args.at(-1) ?? ''];
  const { query, variables } = JSON.parse(input) as {
    query: string;
    variables: Readonly<Record<'id' | 'after' | 'base' | 'ref', string | null | undefined>> & {
      readonly number?: number;
    };
  };
  const [, name] = /^query (\w+)/.exec(query) ?? [];
  const { id, after, number } = variables;
  if (number !== undefined) return [[name, id, number].join(' ')];
  const base = variables.base ?? variables.ref?.replace('refs/heads/', '');
  return [[name, id, base, after], [name, id, base], [name, id], [name]].map((parts) =>
    parts.filter(Boolean).join(' '),
  );
}

export const NOT_FOUND: Reply = {
  body: { data: { node: null }, errors: [{ type: 'NOT_FOUND', path: ['node'] }] },
};
export const NO_PROTECTION: Reply = { status: 404, body: { message: 'Branch not protected' } };
export const HIDDEN: Reply = { status: 404, body: { message: 'Not Found' } };
export const NOT_OFFERED: Reply = {
  status: 403,
  body: { message: 'Upgrade to GitHub Pro or make this repository public to enable this feature.' },
};

const off = { enabled: false };

/** The classic protection as GitHub gives it, with every setting off but those given. */
export function classic(change: object = {}): Reply {
  return {
    body: {
      url: 'https://api.github.com/made-up',
      required_signatures: { url: 'https://api.github.com/made-up', ...off },
      enforce_admins: { url: 'https://api.github.com/made-up', ...off },
      required_linear_history: off,
      allow_force_pushes: off,
      allow_deletions: off,
      block_creations: off,
      required_conversation_resolution: off,
      lock_branch: off,
      allow_fork_syncing: off,
      ...change,
    },
  };
}

export const classicChecks = (names: readonly string[], change: object = {}) => ({
  required_status_checks: {
    url: 'https://api.github.com/made-up',
    strict: false,
    contexts: names,
    contexts_url: 'https://api.github.com/made-up',
    checks: names.map((context) => ({ context, app_id: null })),
    ...change,
  },
});

export const classicReviews = (change: object = {}) => ({
  required_pull_request_reviews: {
    url: 'https://api.github.com/made-up',
    dismiss_stale_reviews: false,
    require_code_owner_reviews: false,
    require_last_push_approval: false,
    required_approving_review_count: 0,
    ...change,
  },
});

/** A rule of a ruleset. */
export const rule = (type: string, parameters?: object) => ({
  type,
  ...(parameters ? { parameters } : {}),
  ruleset_source_type: 'Repository',
  ruleset_source: 'acme/made-up-shop',
  ruleset_id: 1,
});

export const pullRequestRule = (change: object = {}) =>
  rule('pull_request', {
    required_approving_review_count: 0,
    dismiss_stale_reviews_on_push: false,
    required_reviewers: [],
    dismissal_restriction: { enabled: false, allowed_actors: [] },
    require_code_owner_review: false,
    require_last_push_approval: false,
    required_review_thread_resolution: false,
    allowed_merge_methods: ['merge', 'squash', 'rebase'],
    ...change,
  });

export const checksRule = (names: readonly string[], change: object = {}) =>
  rule('required_status_checks', {
    strict_required_status_checks_policy: false,
    do_not_enforce_on_create: true,
    required_status_checks: names.map((context) => ({ context, integration_id: 15368 })),
    ...change,
  });

export const checkRun = (name: string, event: string | null = 'pull_request', app = 15368) => ({
  __typename: 'CheckRun',
  name,
  checkSuite: {
    app: { databaseId: app, name: app === 15368 ? 'GitHub Actions' : 'Made-up App' },
    workflowRun: event === null ? null : { event },
  },
});

const conclusions: Readonly<Record<string, string | null>> = { IN_PROGRESS: null, QUEUED: null };

/** An answer on the last commit of a pull request: `word` is a conclusion, or a state not over. */
export const answered = (
  name: string,
  word = 'SUCCESS',
  { app = 15368, event = 'pull_request', number = 1, workflow = 1 } = {},
) => ({
  __typename: 'CheckRun',
  name,
  status: word in conclusions ? word : 'COMPLETED',
  conclusion: word in conclusions ? null : word,
  checkSuite: {
    app: { databaseId: app },
    workflowRun: { runNumber: number, event, workflow: { databaseId: workflow } },
  },
});

export interface MadeUpPull {
  /** Else it is by its place in the list. */
  readonly number?: number;
  readonly title: string;
  readonly commit?: string;
  readonly author?: string | null;
  readonly draft?: boolean;
  readonly mergeable?: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  readonly base?: string;
  readonly checks?: readonly object[];
  readonly totalChecks?: number;
  readonly mergeChecks?: boolean;
  /** GitHub's own words. */
  readonly mergeState?: string;
  readonly review?: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED';
  readonly mine?: boolean;
  readonly approvedByMe?: boolean;
  /** The issues that it closes, of this repository or of the one with that number. */
  readonly closes?: readonly (
    number | { readonly number: number; readonly of?: number; readonly open?: boolean }
  )[];
  readonly body?: string;
  readonly files?: number;
  /** When its last commit was made. */
  readonly at?: string;
}

const MERGE_STATES = { MERGEABLE: 'CLEAN', CONFLICTING: 'DIRTY', UNKNOWN: 'UNKNOWN' } as const;

export interface MadeUpOpen {
  /** By their titles, written by the person who asks. */
  readonly issues?: readonly (string | { readonly title: string; readonly mine: boolean })[];
  readonly totalIssues?: number;
  readonly pulls?: readonly MadeUpPull[];
  readonly totalPulls?: number;
}

export interface MadeUpIssue {
  readonly title?: string;
  readonly body?: string;
  readonly open?: boolean;
  readonly mine?: boolean;
  readonly author?: string | null;
  /** The pull requests that close it, with the state of each in GitHub's words. */
  readonly closedBy?: readonly {
    readonly number: number;
    readonly state?: 'OPEN' | 'CLOSED' | 'MERGED';
    readonly of?: number;
  }[];
}

const issueIdOf = (repository: number, number: number) =>
  `I_${String(repository)}_${String(number)}`;

/** One issue, as it is when it is read alone. */
export function issueReply(repository: number, number: number, one: MadeUpIssue = {}): Replies {
  const { title = 'Made-up issue', body = 'Made-up text', open = true, mine = true } = one;
  const author = one.author === undefined ? 'made-up-person' : one.author;
  const issue = {
    ...{ id: issueIdOf(repository, number), number, title, body },
    url: `https://github.com/acme/made-up-shop/issues/${String(number)}`,
    state: open ? 'OPEN' : 'CLOSED',
    viewerDidAuthor: mine,
    author: author === null ? null : { login: author },
    closedByPullRequestsReferences: {
      nodes: (one.closedBy ?? []).map(({ number: pull, state = 'OPEN', of = repository }) => ({
        ...{ number: pull, state, repository: { databaseId: of } },
      })),
    },
  };
  return {
    [`issue ${nodeIdOf(repository)} ${String(number)}`]: {
      body: { data: { node: { databaseId: repository, issue } } },
    },
  };
}

/** The issues that are in "next" as GitHub has them now, in the answer of what is open. */
export function withNext(
  replies: Replies,
  repository: number,
  issues: readonly (MadeUpIssue & { readonly number: number; readonly movedTo?: number })[],
): Replies {
  const name = `open ${nodeIdOf(repository)}`;
  const { data } = replies[name]?.body as { data: object };
  const nodes = issues.map(
    ({ number, title = 'Made-up issue', body = 'Made-up text', ...one }) => ({
      ...{ id: issueIdOf(repository, number), number, title, body },
      state: (one.open ?? true) ? 'OPEN' : 'CLOSED',
      repository: { databaseId: one.movedTo ?? repository },
    }),
  );
  return { ...replies, [name]: { body: { data: { ...data, nodes } } } };
}

const closingNodes = (repository: number, closes: MadeUpPull['closes'] = []) =>
  closes.map((closed) => {
    const all = typeof closed === 'number' ? { number: closed } : closed;
    const { number, of = repository, open = true } = all;
    const title = `Made-up issue ${String(number)}`;
    const state = open ? 'OPEN' : 'CLOSED';
    return { number, title, state, repository: { databaseId: of } };
  });

function pullNode(one: MadeUp, pull: MadeUpPull, number: number) {
  const { checks, mergeable = 'MERGEABLE', author = 'made-up-person' } = pull;
  return {
    number,
    title: pull.title,
    url: `https://github.com/${nameOf(one)}/pull/${String(number)}`,
    isDraft: pull.draft ?? false,
    mergeable,
    baseRefName: pull.base ?? one.defaultBranch ?? 'main',
    headRefName: `${String(number)}-made-up`,
    mergeStateStatus: pull.mergeState ?? MERGE_STATES[mergeable],
    reviewDecision: pull.review ?? null,
    viewerDidAuthor: pull.mine ?? false,
    viewerLatestReview: pull.approvedByMe ? { state: 'APPROVED' } : null,
    viewerMergeHeadlineText: `${pull.title} (#${String(number)})`,
    body: pull.body ?? 'Made-up text',
    changedFiles: pull.files ?? 1,
    closingIssuesReferences: { nodes: closingNodes(one.id, pull.closes) },
    author: author === null ? null : { login: author },
    commits: {
      nodes: [
        {
          commit: {
            oid: pull.commit ?? SHA,
            committedDate: pull.at ?? '2027-01-01T09:00:00Z',
            statusCheckRollup: checks
              ? { contexts: { totalCount: pull.totalChecks ?? checks.length, nodes: checks } }
              : null,
          },
        },
      ],
    },
    potentialMergeCommit:
      mergeable === 'MERGEABLE'
        ? { statusCheckRollup: pull.mergeChecks ? { state: 'SUCCESS' } : null }
        : null,
  };
}

/** One pull request, as it is when it is read alone. */
export const pullReply = (
  one: MadeUp,
  number: number,
  pull: MadeUpPull & {
    readonly state?: 'OPEN' | 'CLOSED' | 'MERGED';
    /** Who is signed in to `gh`. */
    readonly account?: string;
  },
): Replies => ({
  [`pull ${nodeIdOf(one.id)} ${String(number)}`]: {
    body: {
      data: {
        viewer: { login: pull.account ?? 'made-up-person' },
        node: {
          databaseId: one.id,
          pullRequest: { state: pull.state ?? 'OPEN', ...pullNode(one, pull, number) },
        },
      },
    },
  },
});

export interface MadeUpMerged {
  readonly number: number;
  readonly title?: string;
  readonly commit: string;
  readonly at: string;
  /** What ran on it, in GitHub's words. */
  readonly runs?: readonly {
    readonly path?: string;
    readonly event?: string;
    readonly word?: string;
    readonly number?: number;
  }[];
  readonly totalRuns?: number;
  readonly mine?: boolean;
  readonly closes?: MadeUpPull['closes'];
}
export interface MadeUpTag {
  readonly name: string;
  readonly commit: string;
  readonly at: string;
  /** When its release came out. Without it, it is a tag alone. */
  readonly out?: string;
  /** A tag with a text of its own: GitHub puts the commit inside it. */
  readonly annotated?: boolean;
}

/** What was merged in a branch, and the tags. */
export function mergedReply(
  one: MadeUp,
  base: string,
  all: readonly MadeUpMerged[],
  tags: readonly MadeUpTag[] = [],
  allTags = tags.length,
): Replies {
  const url = `https://github.com/${nameOf(one)}`;
  return {
    [`merged ${nodeIdOf(one.id)} ${base}`]: {
      body: {
        data: {
          node: {
            databaseId: one.id,
            nameWithOwner: nameOf(one),
            pullRequests: {
              nodes: all.map(
                ({
                  number,
                  title = 'made up',
                  commit,
                  at,
                  runs = [],
                  totalRuns,
                  mine = false,
                  closes,
                }) => ({
                  ...{ number, title, url: `${url}/pull/${String(number)}`, mergedAt: at },
                  ...{ author: { login: 'made-up-person' }, viewerDidAuthor: mine },
                  closingIssuesReferences: { nodes: closingNodes(one.id, closes) },
                  mergeCommit: {
                    ...{ oid: commit, committedDate: at },
                    checkSuites: {
                      totalCount: totalRuns ?? runs.length,
                      nodes: runs.map(
                        ({ path, event = 'push', word = 'SUCCESS', number: run = 1 }) => ({
                          status: word in conclusions ? word : 'COMPLETED',
                          conclusion: word in conclusions ? null : word,
                          createdAt: at,
                          updatedAt: new Date(Date.parse(at) + 60_000).toISOString(),
                          workflowRun: {
                            ...{ url: `${url}/actions/runs/${String(run)}`, event, runNumber: run },
                            file: path === undefined ? null : { path },
                          },
                        }),
                      ),
                    },
                  },
                }),
              ),
            },
            releases: {
              nodes: tags.flatMap(({ name, out }) =>
                out === undefined ? [] : [{ tagName: name, publishedAt: out }],
              ),
            },
            refs: {
              totalCount: allTags,
              nodes: tags.map(({ name, commit, at, annotated }) => {
                const target = { oid: commit, committedDate: at };
                return { name, target: annotated ? { oid: 'f'.repeat(40), target } : target };
              }),
            },
          },
        },
      },
    },
  };
}

/** The numbers go down from 100, as the newest is the first. */
function openReply(one: MadeUp): Reply {
  const { issues = [], pulls = [], totalIssues, totalPulls } = one.open ?? {};
  const url = `https://github.com/${nameOf(one)}`;
  return {
    body: {
      data: {
        viewer: { login: 'made-up-person' },
        node: {
          databaseId: one.id,
          nameWithOwner: nameOf(one),
          issues: {
            totalCount: totalIssues ?? issues.length,
            nodes: issues.map((one, at) => {
              const { title, mine } = typeof one === 'string' ? { title: one, mine: true } : one;
              const number = 100 - at;
              return {
                ...{ number, title, url: `${url}/issues/${String(number)}` },
                viewerDidAuthor: mine,
              };
            }),
          },
          pullRequests: {
            totalCount: totalPulls ?? pulls.length,
            nodes: pulls.map((pull, at) => pullNode(one, pull, pull.number ?? 200 - at)),
          },
        },
      },
    },
  };
}

export interface Branch {
  readonly classic?: Reply;
  readonly rules?: readonly object[] | Reply;
  /** Whether the person may go round its rules, in GitHub's words. */
  readonly bypass?: string;
  /** `protection` of the branch's own answer. */
  readonly own?: object;
  readonly updateRule?: object | null;
  readonly root?: readonly string[];
  /** The scripts of its `package.json`: with them it is a Node repository. */
  readonly scripts?: Readonly<Record<string, string>>;
  readonly workflows?: Readonly<Record<string, string>>;
  /** What was seen on the latest pull requests, one list for each. */
  readonly seen?: readonly (readonly object[])[];
}

export interface MadeUp {
  readonly id: number;
  readonly name?: string;
  readonly permission?: string;
  readonly defaultBranch?: string;
  readonly ways?: readonly ('squash' | 'merge' | 'rebase')[];
  readonly tags?: number;
  readonly releases?: number;
  readonly branches?: Readonly<Record<string, Branch>>;
  /** Old names that GitHub still answers to. */
  readonly renamed?: Readonly<Record<string, string>>;
  /** The paths of the workflows that are turned off. */
  readonly off?: readonly string[];
  readonly open?: MadeUpOpen;
  /** Changes to its line in the list of the person's repositories. */
  readonly listed?: object;
}

const nameOf = ({ id, name }: MadeUp) => name ?? `acme/made-up-${String(id)}`;
export const nodeIdOf = (id: number) => `R_${String(id)}`;
const seenOn = (nodes: readonly object[]) => ({
  title: 'fix: made-up words',
  commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes } } } }] },
});
const lastPage = { hasNextPage: false, endCursor: null };

export function mineOf(...all: readonly MadeUp[]): Reply {
  const nodes = all.map((one) => ({
    id: nodeIdOf(one.id),
    databaseId: one.id,
    nameWithOwner: nameOf(one),
    isPrivate: false,
    isArchived: false,
    isEmpty: false,
    hasIssuesEnabled: true,
    hasPullRequestsEnabled: true,
    viewerPermission: one.permission ?? 'ADMIN',
    defaultBranchRef: { name: one.defaultBranch ?? 'main' },
    ...one.listed,
  }));
  return { body: { data: { viewer: { repositories: { pageInfo: lastPage, nodes } } } } };
}

/** The commit at the end of every branch. */
export const SHA = 'a'.repeat(40);

/** A branch that has had these commits, one after the other, and how it is to each of them. */
export function baseReplies(id: number, name: string, ...commits: readonly string[]): Replies {
  const at = `repositories/${String(id)}`;
  const last = commits.at(-1);
  const replies = commits.map((one) => [
    `${at}/compare/${one}...${encodeURIComponent(`refs/heads/${name}`)}?per_page=1&page=2`,
    { body: { status: one === last ? 'identical' : 'ahead' } },
  ]);
  return Object.fromEntries(replies) as Replies;
}

function branchReplies(one: MadeUp, name: string, branch: Branch): Replies {
  const { id, ways = ['squash', 'merge'], tags = 0, releases = 0 } = one;
  const at = `repositories/${String(id)}`;
  const encoded = encodeURIComponent(name);
  const { rules = [], seen = [], workflows = {} } = branch;
  return {
    [`${at}/branches/${encoded}`]: {
      body: { name, protected: true, protection: branch.own ?? off, commit: { sha: SHA } },
    },
    ...baseReplies(id, name, SHA),
    [`${at}/branches/${encoded}/protection`]: branch.classic ?? NO_PROTECTION,
    [`${at}/rules/branches/${encoded}?per_page=100&page=1`]:
      'body' in rules ? rules : { body: rules },
    ...(branch.bypass === undefined
      ? {}
      : { [`${at}/rulesets/1`]: { body: { id: 1, current_user_can_bypass: branch.bypass } } }),
    [`profile ${nodeIdOf(id)} ${name}`]: {
      body: {
        data: {
          node: {
            databaseId: id,
            nameWithOwner: nameOf(one),
            viewerPermission: one.permission ?? 'ADMIN',
            squashMergeAllowed: ways.includes('squash'),
            mergeCommitAllowed: ways.includes('merge'),
            rebaseMergeAllowed: ways.includes('rebase'),
            defaultBranchRef: { name: one.defaultBranch ?? 'main' },
            ref: { name, refUpdateRule: branch.updateRule ?? null },
            tags: { totalCount: tags },
            releases: { totalCount: releases },
            root: { entries: (branch.root ?? ['README.md']).map((file) => ({ name: file })) },
            flows:
              Object.keys(workflows).length === 0
                ? null
                : {
                    entries: Object.entries(workflows).map(([file, text]) => ({
                      name: file,
                      object: { text, isTruncated: false },
                    })),
                  },
          },
        },
      },
    },
    [`seenChecks ${nodeIdOf(id)} ${name}`]: {
      body: { data: { node: { pullRequests: { nodes: seen.map(seenOn) } } } },
    },
  };
}

const entry = (name: string) => ({ name });

/** All that is asked of one repository, by the names of `namesOf`. */
export function repository(one: MadeUp): Replies {
  const branches = one.branches ?? { main: {} };
  const at = `repositories/${String(one.id)}`;
  const replies: Record<string, Reply> = {};
  for (const [name, branch] of Object.entries(branches)) {
    Object.assign(replies, branchReplies(one, name, branch));
  }
  for (const [old, name] of Object.entries(one.renamed ?? {})) {
    const answers = branchReplies(one, name, branches[name] ?? {});
    for (const [key, reply] of Object.entries(answers)) {
      const oldKey = key
        .replace(`branches/${encodeURIComponent(name)}`, `branches/${encodeURIComponent(old)}`)
        .replace(`${nodeIdOf(one.id)} ${name}`, `${nodeIdOf(one.id)} ${old}`);
      replies[oldKey] = reply;
    }
  }
  // A branch that is not there: the repository is still told, and its rules are an empty list.
  const gone = branchReplies(one, 'gone', {})[`profile ${nodeIdOf(one.id)} gone`];
  const node = (gone?.body as { data: { node: object } }).data.node;
  replies[`profile ${nodeIdOf(one.id)}`] = {
    body: { data: { node: { ...node, ref: null, root: null, flows: null } } },
  };
  replies[`seenChecks ${nodeIdOf(one.id)}`] = {
    body: { data: { node: { pullRequests: { nodes: [] } } } },
  };
  const [first = {}] = Object.values(branches);
  const scripts = first.scripts && ['package.json', 'package-lock.json'];
  replies[`manifest ${nodeIdOf(one.id)}`] = {
    body: {
      data: {
        node: {
          root: { entries: [...(first.root ?? ['README.md']), ...(scripts ?? [])].map(entry) },
          file: scripts
            ? { text: JSON.stringify({ scripts: first.scripts }), isTruncated: false }
            : null,
        },
      },
    },
  };
  replies[`branches ${nodeIdOf(one.id)}`] = {
    body: {
      data: {
        node: {
          refs: { pageInfo: lastPage, nodes: Object.keys(branches).map((name) => ({ name })) },
        },
      },
    },
  };
  replies[`open ${nodeIdOf(one.id)}`] = openReply(one);
  replies[`merged ${nodeIdOf(one.id)}`] =
    Object.values(mergedReply(one, 'any', []))[0] ?? NOT_FOUND;
  const paths = new Set(
    Object.values(branches).flatMap(({ workflows = {} }) =>
      Object.keys(workflows).map((file) => `.github/workflows/${file}`),
    ),
  );
  replies[`${at}/actions/workflows?per_page=100&page=1`] = {
    body: {
      total_count: paths.size + 1,
      workflows: [
        ...[...paths].map((path) => ({
          path,
          state: one.off?.includes(path) ? 'disabled_manually' : 'active',
        })),
        { path: 'dynamic/github-code-scanning/codeql', state: 'active' },
      ],
    },
  };
  return replies;
}

/** What GitHub says of anything else. */
export function nothing(args: readonly string[]): Reply {
  if (args[1] === 'graphql') return NOT_FOUND;
  return args.at(-1)?.includes('/rules/') ? { body: [] } : HIDDEN;
}
