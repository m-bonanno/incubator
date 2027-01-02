import type {
  CheckAnswer,
  Newest,
  ListedIssue,
  OpenIssue,
  OpenPull,
  PullChecks,
  PullToRead,
  ToMerge,
  ToPress,
} from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { nodeOf, type Fault } from './graphql.ts';
import type { ToldIssue } from './next.ts';
import { graphqlRate, type Rate } from './rate.ts';
import { plain } from './read-issue.ts';
import type { Ids } from './read-profile.ts';

type Context =
  | { readonly __typename: 'StatusContext'; readonly context: string; readonly state: string }
  | {
      readonly __typename: 'CheckRun';
      readonly name: string;
      readonly status: string;
      readonly conclusion: string | null;
      readonly checkSuite: {
        readonly app: { readonly databaseId: number } | null;
        readonly workflowRun: {
          readonly runNumber: number;
          readonly event: string;
          readonly workflow: { readonly databaseId: number };
        } | null;
      } | null;
    };

/** What a pull request says of the issues that it closes. */
export interface Closing {
  readonly closingIssuesReferences: {
    readonly nodes: readonly ({
      readonly number: number;
      readonly title: string;
      readonly state: string;
      readonly repository: { readonly databaseId: number };
    } | null)[];
  } | null;
}

interface PullNode extends OpenIssue, Closing {
  readonly isDraft: boolean;
  readonly mergeable: string;
  readonly baseRefName: string;
  readonly author: { readonly login: string } | null;
  readonly mergeStateStatus: string;
  readonly reviewDecision: string | null;
  readonly viewerDidAuthor: boolean;
  readonly viewerLatestReview: { readonly state: string } | null;
  readonly commits: {
    readonly nodes: readonly {
      readonly commit: {
        readonly oid: string;
        readonly committedDate: string;
        readonly statusCheckRollup: {
          readonly contexts: {
            readonly totalCount: number;
            readonly nodes: readonly (Context | null)[];
          };
        } | null;
      };
    }[];
  };
  readonly potentialMergeCommit: { readonly statusCheckRollup: object | null } | null;
}

interface Listed<T> {
  readonly totalCount: number;
  readonly nodes: readonly (T | null)[];
}

interface OpenNode {
  readonly databaseId: number;
  readonly nameWithOwner: string;
  readonly issues: Listed<OpenIssue & { readonly viewerDidAuthor: boolean }>;
  readonly pullRequests: Listed<PullNode>;
}

/** A pull request as it was read. Its state is not in it: that follows the profile too. */
export interface ReadPull
  extends Omit<OpenPull, 'state' | 'waits'>, Pick<ToMerge, 'merge' | 'review'> {
  /** Not there when GitHub did not give them. */
  readonly checks?: PullChecks;
}

export interface ReadOpen {
  readonly name: string;
  /** Who `gh` is signed in to GitHub as. */
  readonly account?: string;
  readonly issues: Newest<ListedIssue>;
  readonly pulls: Newest<ReadPull>;
}

const CHECKS: Readonly<Record<string, CheckAnswer['result']>> = {
  SUCCESS: 'passed',
  NEUTRAL: 'passed',
  SKIPPED: 'skipped',
};
const STATUSES: Readonly<Record<string, CheckAnswer['result']>> = {
  SUCCESS: 'passed',
  FAILURE: 'failed',
  ERROR: 'failed',
};

function answerOf(context: Context): CheckAnswer {
  if (context.__typename === 'StatusContext') {
    const { context: name, state } = context;
    return { name, result: STATUSES[state] ?? 'pending', word: state };
  }
  const { name, status, conclusion, checkSuite } = context;
  const { app, workflowRun: run } = checkSuite ?? {};
  const over = status === 'COMPLETED' && conclusion !== null;
  return {
    name,
    ...(app ? { app: app.databaseId } : {}),
    ...(run
      ? { run: { workflow: run.workflow.databaseId, event: run.event, number: run.runNumber } }
      : {}),
    result: over ? (CHECKS[conclusion] ?? 'failed') : 'pending',
    word: over ? conclusion : status,
  };
}

const CONFLICTS: Readonly<Record<string, OpenPull['conflict']>> = {
  MERGEABLE: 'no',
  CONFLICTING: 'yes',
};

function mergeOf({ mergeable, potentialMergeCommit: merge }: PullNode): PullChecks['merge'] {
  if (merge?.statusCheckRollup) return 'has checks';
  // With a conflict there is no test merge, and there will be none.
  return mergeable === 'CONFLICTING' || (mergeable === 'MERGEABLE' && merge) ? 'none' : 'not ready';
}

const MERGES: Readonly<Record<string, ToMerge['merge']>> = {
  CLEAN: 'allowed',
  HAS_HOOKS: 'allowed',
  // A check that is not required is not green.
  UNSTABLE: 'allowed',
  BEHIND: 'behind',
  BLOCKED: 'blocked',
};

function reviewOf(node: PullNode): ToMerge['review'] {
  if (node.reviewDecision === 'CHANGES_REQUESTED') return 'changes asked';
  if (node.reviewDecision !== 'REVIEW_REQUIRED') return undefined;
  const isGiven = node.viewerDidAuthor || node.viewerLatestReview?.state === 'APPROVED';
  return isGiven ? 'another missing' : 'yours missing';
}

/** Those of the same repository: of another one the number would be a false one. */
export const closedBy = ({ closingIssuesReferences: closing }: Closing, repository: number) =>
  (closing?.nodes ?? []).flatMap((one) =>
    one?.repository.databaseId === repository
      ? [{ number: one.number, title: one.title, isOpen: one.state === 'OPEN' }]
      : [],
  );

function pullOf(node: PullNode, repository: number, isTold: boolean): ReadPull {
  const { number, title, url, author } = node;
  const commit = node.commits.nodes[0]?.commit;
  const contexts = commit?.statusCheckRollup?.contexts;
  const list = contexts?.nodes.filter((one) => one !== null).map(answerOf) ?? [];
  const whole = list.length === (contexts?.totalCount ?? 0);
  const review = reviewOf(node);
  // Another can have closed it already.
  const closes = closedBy(node, repository).flatMap(({ number: issue, isOpen }) =>
    isOpen ? [issue] : [],
  );
  return {
    number,
    title,
    url,
    ...(author ? { author: author.login } : {}),
    ...(node.viewerDidAuthor ? { mine: true } : {}),
    ...(commit ? { commit: commit.oid } : {}),
    draft: node.isDraft,
    conflict: CONFLICTS[node.mergeable] ?? 'not known yet',
    base: node.baseRefName,
    merge: MERGES[node.mergeStateStatus] ?? 'not known yet',
    ...(review ? { review } : {}),
    ...(closes.length > 0 ? { closes } : {}),
    ...(isTold ? { checks: { list, whole, merge: mergeOf(node) } } : {}),
  };
}

/** The place, in the list at `list`, of what an error is about. */
function placeIn({ path = [] }: Fault, ...list: readonly string[]): number | undefined {
  const at = path[list.length];
  return list.every((name, index) => path[index] === name) && typeof at === 'number'
    ? at
    : undefined;
}
const pullAt = (error: Fault) => placeIn(error, 'node', 'pullRequests', 'nodes');
const nextAt = (error: Fault) => placeIn(error, 'nodes');

interface NextNode {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state: string;
  readonly repository: { readonly databaseId: number };
}

/** Nothing is said of one that GitHub did not give, unless it says that it is not there. */
function nextOf(
  repository: number,
  asked: readonly string[],
  nodes: readonly (NextNode | null)[],
  errors: readonly Fault[],
  pulls: readonly ReadPull[],
): readonly ToldIssue[] {
  const missing = new Set(errors.filter(({ type }) => type === 'NOT_FOUND').map(nextAt));
  return asked.flatMap((nodeId, at): readonly ToldIssue[] => {
    const node = nodes[at];
    if (!node) return missing.has(at) ? [{ nodeId, is: 'gone' }] : [];
    const isHere = node.state === 'OPEN' && node.repository.databaseId === repository;
    if (!isHere) return [{ nodeId, is: 'gone' }];
    const closing = pulls.flatMap((one) => (one.closes?.includes(node.number) ? [one.number] : []));
    return [
      {
        ...{ nodeId, is: 'open', title: node.title, body: plain(node.body) },
        ...(closing.length > 0 ? { closedBy: closing } : {}),
      },
    ];
  });
}

/**
 * The open issues and pull requests of one repository, and how those of `next` are now, in one query.
 */
export async function readOpen(
  gh: Gh,
  { id, nodeId }: Ids,
  next: readonly string[] = [],
): Promise<{
  readonly answer: ReadOpen;
  readonly next: readonly ToldIssue[];
  readonly rate: Rate | undefined;
}> {
  const told = await gh.ask(calls.open(nodeId, next));
  const { errors = [], ...body } = (told.body ?? {}) as { errors?: readonly Fault[] };
  // An error on one pull request hides its checks, and nothing of the others.
  const broken = new Set(
    errors.filter(({ path }) => !path?.includes('closingIssuesReferences')).map(pullAt),
  );
  const others = errors.filter(
    (error) => pullAt(error) === undefined && nextAt(error) === undefined,
  );
  const node = nodeOf({
    ...told,
    body: others.length === 0 ? body : { ...body, errors: others },
  }) as OpenNode;
  if (node.databaseId !== id) throw new GhFailure('not found');

  const { issues, pullRequests } = node;
  const { nodes = [], viewer } = (
    body as { data: { nodes?: NextNode[]; viewer?: { login: string } | null } }
  ).data;
  const pulls = pullRequests.nodes.flatMap((one, at) =>
    one ? [pullOf(one, id, !broken.has(at))] : [],
  );
  return {
    answer: {
      name: node.nameWithOwner,
      ...(viewer ? { account: viewer.login } : {}),
      issues: {
        total: issues.totalCount,
        list: issues.nodes
          .filter((one) => one !== null)
          .map(({ viewerDidAuthor, ...one }) => ({
            ...one,
            ...(viewerDidAuthor && { mine: true }),
          })),
      },
      pulls: { total: pullRequests.totalCount, list: pulls },
    },
    next: nextOf(id, next, nodes, errors, pulls),
    rate: graphqlRate(body),
  };
}

/** A pull request that is asked for alone: it can be closed, or merged. */
export interface OnePull extends ReadPull, PullToRead {
  readonly is: ToPress['is'];
  readonly commit: string;
  readonly branch: string;
  /** The name on GitHub of who asked for it. */
  readonly account: string;
  /** The first line of the commit that a squash makes. */
  readonly headline: string;
}

const STATES: Readonly<Record<string, ToPress['is']>> = { OPEN: 'open', MERGED: 'merged' };

export async function readPull(
  gh: Pick<Gh, 'ask'>,
  { id, nodeId }: Ids,
  number: number,
): Promise<OnePull> {
  const answer = await gh.ask(calls.pull(nodeId, number));
  const node = nodeOf(answer) as {
    readonly databaseId: number;
    readonly pullRequest:
      | (PullNode & {
          readonly state: string;
          readonly body: string;
          readonly changedFiles: number;
          readonly headRefName: string;
          readonly viewerMergeHeadlineText: string;
        })
      | null;
  };
  const { pullRequest: one } = node;
  if (node.databaseId !== id || one?.number !== number) throw new GhFailure('not found');
  const { commit, ...pull } = pullOf(one, id, true);
  const { viewer } = (answer.body as { data: { viewer?: { login?: string } | null } }).data;
  const account = viewer?.login;
  if (commit === undefined || account === undefined) throw new GhFailure('unexpected');
  const is = STATES[one.state] ?? 'closed';
  return {
    ...{ ...pull, commit, account, is, branch: one.headRefName },
    headline: one.viewerMergeHeadlineText,
    ...{
      body: plain(one.body),
      files: one.changedFiles,
      closing: closedBy(one, id).map(({ number: issue, title }) => ({ number: issue, title })),
    },
    changedAt: Date.parse(one.commits.nodes[0]?.commit.committedDate ?? ''),
  };
}
