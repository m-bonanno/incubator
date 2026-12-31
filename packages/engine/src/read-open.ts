import type { CheckAnswer, Newest, OpenIssue, OpenPull, PullChecks } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { nodeOf, type Fault } from './graphql.ts';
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

interface PullNode extends OpenIssue {
  readonly isDraft: boolean;
  readonly mergeable: string;
  readonly baseRefName: string;
  readonly author: { readonly login: string } | null;
  readonly commits: {
    readonly nodes: readonly {
      readonly commit: {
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
  readonly issues: Listed<OpenIssue>;
  readonly pullRequests: Listed<PullNode>;
}

/** A pull request as it was read. Its state is not in it: that follows the profile too. */
export interface ReadPull extends Omit<OpenPull, 'state'> {
  /** Not there when GitHub did not give them. */
  readonly checks?: PullChecks;
}

export interface ReadOpen {
  readonly name: string;
  readonly issues: Newest<OpenIssue>;
  readonly pulls: Newest<ReadPull>;
}

/** GitHub's hourly limit, after a read. */
export interface Rate {
  readonly cost: number;
  readonly remaining: number;
  readonly limit: number;
  readonly resetsAt: number;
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

function pullOf(node: PullNode, isTold: boolean): ReadPull {
  const { number, title, url, author } = node;
  const contexts = node.commits.nodes[0]?.commit.statusCheckRollup?.contexts;
  const list = contexts?.nodes.filter((one) => one !== null).map(answerOf) ?? [];
  const whole = list.length === (contexts?.totalCount ?? 0);
  return {
    number,
    title,
    url,
    ...(author ? { author: author.login } : {}),
    draft: node.isDraft,
    conflict: CONFLICTS[node.mergeable] ?? 'not known yet',
    base: node.baseRefName,
    ...(isTold ? { checks: { list, whole, merge: mergeOf(node) } } : {}),
  };
}

/** The place in the list of the pull request that an error is about. */
function placeOf({ path = [] }: Fault): number | undefined {
  const [node, pulls, nodes, at] = path;
  const isOfOne = node === 'node' && pulls === 'pullRequests' && nodes === 'nodes';
  return isOfOne && typeof at === 'number' ? at : undefined;
}

function rateOf(body: unknown): Rate | undefined {
  const { rateLimit } =
    (body as { data?: { rateLimit?: Omit<Rate, 'resetsAt'> & { resetAt: string } } }).data ?? {};
  if (!rateLimit) return undefined;
  const { cost, remaining, limit, resetAt } = rateLimit;
  return { cost, remaining, limit, resetsAt: Date.parse(resetAt) };
}

/** The open issues and pull requests of one repository, in one query. */
export async function readOpen(
  gh: Gh,
  { id, nodeId }: Ids,
): Promise<{ readonly answer: ReadOpen; readonly rate: Rate | undefined }> {
  const told = await gh.ask(calls.open(nodeId));
  const { errors = [], ...body } = (told.body ?? {}) as { errors?: readonly Fault[] };
  // An error on one pull request hides its checks, and nothing of the others.
  const broken = new Set(errors.map(placeOf));
  const others = errors.filter((error) => placeOf(error) === undefined);
  const node = nodeOf({
    ...told,
    body: others.length === 0 ? body : { ...body, errors: others },
  }) as OpenNode;
  if (node.databaseId !== id) throw new GhFailure('not found');

  const { issues, pullRequests } = node;
  return {
    answer: {
      name: node.nameWithOwner,
      issues: { total: issues.totalCount, list: issues.nodes.filter((one) => one !== null) },
      pulls: {
        total: pullRequests.totalCount,
        list: pullRequests.nodes.flatMap((one, at) => (one ? [pullOf(one, !broken.has(at))] : [])),
      },
    },
    rate: rateOf(body),
  };
}
