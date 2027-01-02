import {
  isBeta,
  type LastVersions,
  type MergedPull,
  type ToldRelease,
  type Version,
} from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { nodeOf, withoutFaultsOn } from './graphql.ts';
import { graphqlRate, type Rate } from './rate.ts';
import { closedBy, type Closing } from './read-open.ts';
import type { Ids } from './read-profile.ts';

type Run = NonNullable<ToldRelease['run']> & { readonly path: string };

/** A pull request that was merged, and what GitHub tells of its commit since. */
export interface ReadMerged
  extends
    Omit<MergedPull, 'release'>,
    Pick<ToldRelease, 'version' | 'tagCommitAt' | 'whole' | 'versionKnown'> {
  /** The one that its merge made, or the last of them. */
  readonly commit: string;
  /** The last run of each workflow that the merge began. */
  readonly runs: readonly Run[];
}

interface Commit {
  readonly oid: string;
  readonly committedDate?: string;
}
interface Suite {
  readonly status: string;
  readonly conclusion: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly workflowRun: {
    readonly url: string;
    readonly event: string;
    readonly runNumber: number;
    readonly file: { readonly path: string } | null;
  } | null;
}
interface MergedNode {
  readonly databaseId: number;
  readonly nameWithOwner: string;
  readonly pullRequests: {
    readonly nodes: readonly (Closing & {
      readonly number: number;
      readonly title: string;
      readonly url: string;
      readonly mergedAt: string;
      readonly author: { readonly login: string } | null;
      readonly viewerDidAuthor: boolean;
      readonly mergeCommit:
        | (Required<Commit> & {
            readonly checkSuites: {
              readonly totalCount: number;
              readonly nodes: readonly Suite[];
            } | null;
          })
        | null;
    })[];
  };
  readonly releases: {
    readonly nodes: readonly { readonly tagName: string; readonly publishedAt: string | null }[];
  } | null;
  readonly refs: {
    readonly totalCount: number;
    readonly nodes: readonly {
      readonly name: string;
      readonly target: Commit & { readonly target?: Commit };
    }[];
  } | null;
}

const MOST = 10;
/** For each change in one reading: each is a question to GitHub. The next reading goes on. */
const MOST_TAGS = 5;
/** Not `latest`, nor a `v1` that moves. */
const IS_VERSION = /\d\.\d/;

/** What a merge begins: a push, or a workflow that waits for another one. */
const AFTER_MERGE: ReadonlySet<string | undefined> = new Set(['push', 'workflow_run']);

const ENDS: Readonly<Record<string, Run['is']>> = {
  SUCCESS: 'ended',
  NEUTRAL: 'ended',
  SKIPPED: 'ended',
  CANCELLED: 'cancelled',
};

/** GitHub puts it on the last commit of the branch, whatever change the other workflow ran for. */
const isSkipped = ({ conclusion, workflowRun: run }: Suite) =>
  run?.event === 'workflow_run' && conclusion === 'SKIPPED';

function runsOf(suites: readonly Suite[]): readonly Run[] {
  const last = new Map<string, Run & { readonly number: number }>();
  for (const suite of suites) {
    const { status, conclusion, createdAt, updatedAt, workflowRun: run } = suite;
    if (!run?.file || !AFTER_MERGE.has(run.event)) continue;
    const { path } = run.file;
    const before = last.get(path);
    const skipped = isSkipped(suite);
    if (before && (skipped || (before.is !== 'skipped' && before.number > run.runNumber))) continue;
    const isOver = status === 'COMPLETED' && conclusion !== null;
    const ended = isOver ? (ENDS[conclusion] ?? 'failed') : 'running';
    const is = skipped ? 'skipped' : ended;
    const times = { began: Date.parse(createdAt), ended: Date.parse(updatedAt) };
    last.set(path, { path, is, url: run.url, ...times, number: run.runNumber });
  }
  return [...last.values()].map(({ number: _, ...run }) => run);
}

/** Whether `later` has `commit` in it. */
export async function holds(
  gh: Pick<Gh, 'ask'>,
  id: number,
  commit: string,
  later: string,
): Promise<boolean> {
  const { status, body } = await gh.ask(calls.compare(id, commit, later));
  const { status: is } = (body ?? {}) as { status?: unknown };
  if (status !== 200 || typeof is !== 'string') throw new GhFailure('unexpected');
  return is === 'ahead' || is === 'identical';
}

/** Reads the last ones that were merged in a branch, each with the first version that holds it. */
export function createReadMerged(gh: Pick<Gh, 'ask'>) {
  /** What a commit holds never changes. */
  const known = new Map<string, boolean>();

  return async (
    { id, nodeId }: Ids,
    base: string,
  ): Promise<{
    readonly list: readonly ReadMerged[];
    readonly versions: LastVersions;
    readonly rate: Rate | undefined;
  }> => {
    const told = await gh.ask(calls.merged(nodeId, base));
    const answer = withoutFaultsOn('closingIssuesReferences', told);
    const node = nodeOf(answer) as MergedNode;
    if (node.databaseId !== id) throw new GhFailure('not found');
    const read = (node.refs?.nodes ?? [])
      .map(({ name, target }) => ({ name, ...(target.target ?? target) }))
      .map(({ name, oid, committedDate = '' }) => ({ name, oid, at: Date.parse(committedDate) }))
      .sort((one, other) => one.at - other.at);
    const tags = read.filter(({ name }) => IS_VERSION.test(name));
    const olderNotRead = (node.refs?.totalCount ?? 0) > read.length;

    const outAt = new Map(
      node.releases?.nodes.map(({ tagName, publishedAt }) => [tagName, publishedAt]),
    );
    function version(name: string): Version {
      const url = `https://github.com/${node.nameWithOwner}/releases/tag/${encodeURIComponent(name)}`;
      const at = outAt.get(name);
      return { name, url, ...(typeof at === 'string' && { at: Date.parse(at) }) };
    }

    const found = ({ name, at }: (typeof tags)[number]) => ({
      version: version(name),
      tagCommitAt: at,
    });

    async function versionOf(
      commit: Required<Commit>,
    ): Promise<ReturnType<typeof found> | undefined | 'unknown'> {
      const since = Date.parse(commit.committedDate);
      const later = tags.filter(({ at }) => at >= since);
      // The one on the commit itself needs no question.
      const own = later.find(({ oid }) => oid === commit.oid);
      if (own) return found(own);
      let asked = 0;
      for (const tag of later) {
        const { oid } = tag;
        const key = `${commit.oid} ${oid}`;
        let isIn = known.get(key);
        if (isIn === undefined) {
          if ((asked += 1) > MOST_TAGS) return 'unknown';
          isIn = await holds(gh, id, commit.oid, oid);
          known.set(key, isIn);
        }
        if (isIn) return found(tag);
      }
      return olderNotRead && (read[0]?.at ?? 0) >= since ? 'unknown' : undefined;
    }

    const last = node.pullRequests.nodes
      .flatMap((pull) => {
        const { mergeCommit, mergedAt, number, title, url, author, viewerDidAuthor } = pull;
        const closes = closedBy(pull, id).map((one) => one.number);
        return mergeCommit
          ? [
              {
                ...{ number, title, url, at: Date.parse(mergedAt), mergeCommit },
                ...(author && { author: author.login }),
                ...(viewerDidAuthor && { mine: true as const }),
                ...(closes.length > 0 && { closes }),
              },
            ]
          : [];
      })
      .sort((one, other) => other.at - one.at)
      .slice(0, MOST);
    const list: ReadMerged[] = [];
    for (const { mergeCommit, ...pull } of last) {
      const { nodes: suites = [], totalCount = 0 } = mergeCommit.checkSuites ?? {};
      const first = await versionOf(mergeCommit).catch((error: unknown) => {
        // One that holds for all of them is told by the next question.
        if (error instanceof GhFailure) return 'unknown' as const;
        throw error;
      });
      const isNamed = suites.every(
        ({ workflowRun: run }) => !AFTER_MERGE.has(run?.event) || run?.file,
      );
      list.push({
        ...pull,
        commit: mergeCommit.oid,
        runs: runsOf(suites),
        ...(typeof first === 'object' ? first : {}),
        versionKnown: first !== 'unknown',
        whole: suites.length === totalCount && isNamed,
      });
    }

    const all = tags.findLast(({ name }) => !isBeta(name));
    const beta = tags.findLast(({ name }) => isBeta(name));
    const isNewer = beta && (!all || beta.at > all.at);
    const versions = {
      ...(all && { all: version(all.name) }),
      ...(!all && olderNotRead && { allNotKnown: true as const }),
      ...(isNewer && { beta: version(beta.name) }),
    };
    return { list, versions, rate: graphqlRate(answer.body) };
  };
}
