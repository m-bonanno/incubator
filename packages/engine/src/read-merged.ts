import {
  isBeta,
  type LastVersions,
  type MergedPull,
  type ToldRelease,
  type Version,
} from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { nodeOf } from './graphql.ts';
import { graphqlRate, type Rate } from './rate.ts';
import type { Ids } from './read-profile.ts';

type Run = NonNullable<ToldRelease['run']> & { readonly path: string };

/** A pull request that was merged, and what GitHub tells of its commit since. */
export interface ReadMerged
  extends Omit<MergedPull, 'release'>, Pick<ToldRelease, 'version' | 'whole'> {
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
    readonly nodes: readonly {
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
    }[];
  };
  readonly releases: {
    readonly nodes: readonly { readonly tagName: string; readonly publishedAt: string | null }[];
  } | null;
  readonly refs: {
    readonly nodes: readonly {
      readonly name: string;
      readonly target: Commit & { readonly target?: Commit };
    }[];
  } | null;
}

const MOST = 5;
/** Past these it is said that it is not known: each is a question to GitHub. */
const MOST_TAGS = 5;
/** Not `latest`, nor a `v1` that moves. */
const IS_VERSION = /\d+\.\d+/;

/** What a merge begins: a push, or a workflow that waits for another one. */
const AFTER_MERGE: ReadonlySet<string | undefined> = new Set(['push', 'workflow_run']);

const ENDS: Readonly<Record<string, Run['is']>> = {
  SUCCESS: 'ended',
  NEUTRAL: 'ended',
  SKIPPED: 'ended',
  CANCELLED: 'cancelled',
};

function runsOf(suites: readonly Suite[]): readonly Run[] {
  const last = new Map<string, Run & { readonly number: number }>();
  for (const { status, conclusion, createdAt, updatedAt, workflowRun: run } of suites) {
    if (!run?.file || !AFTER_MERGE.has(run.event)) continue;
    const { path } = run.file;
    if ((last.get(path)?.number ?? 0) > run.runNumber) continue;
    const isOver = status === 'COMPLETED' && conclusion !== null;
    const is = isOver ? (ENDS[conclusion] ?? 'failed') : 'running';
    const [began, ended] = [Date.parse(createdAt), Date.parse(updatedAt)];
    last.set(path, { path, is, url: run.url, began, ended, number: run.runNumber });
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

  async function isIn(id: number, commit: string, later: string): Promise<boolean> {
    if (commit === later) return true;
    const key = `${commit} ${later}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const answer = await holds(gh, id, commit, later);
    known.set(key, answer);
    return answer;
  }

  return async (
    { id, nodeId }: Ids,
    base: string,
  ): Promise<{
    readonly list: readonly ReadMerged[];
    readonly versions: LastVersions;
    readonly rate: Rate | undefined;
  }> => {
    const answer = await gh.ask(calls.merged(nodeId, base));
    const node = nodeOf(answer) as MergedNode;
    if (node.databaseId !== id) throw new GhFailure('not found');
    const tags = (node.refs?.nodes ?? [])
      .filter(({ name }) => IS_VERSION.test(name))
      .map(({ name, target }) => ({ name, ...(target.target ?? target) }))
      .map(({ name, oid, committedDate = '' }) => ({ name, oid, at: Date.parse(committedDate) }))
      .sort((one, other) => one.at - other.at);

    const outAt = new Map(
      node.releases?.nodes.map(({ tagName, publishedAt }) => [tagName, publishedAt]),
    );
    function version(name: string): Version {
      const url = `https://github.com/${node.nameWithOwner}/releases/tag/${encodeURIComponent(name)}`;
      const at = outAt.get(name);
      return { name, url, ...(typeof at === 'string' && { at: Date.parse(at) }) };
    }

    async function versionOf(commit: Required<Commit>): Promise<Version | undefined | 'unknown'> {
      const since = Date.parse(commit.committedDate);
      const later = tags.filter(({ at }) => at >= since);
      // The one on the commit itself needs no question.
      const own = later.find(({ oid }) => oid === commit.oid);
      for (const { name, oid } of own ? [own] : later.slice(0, MOST_TAGS)) {
        if (!(await isIn(id, commit.oid, oid))) continue;
        return version(name);
      }
      return later.length > MOST_TAGS ? 'unknown' : undefined;
    }

    const last = node.pullRequests.nodes
      .flatMap(({ mergeCommit, mergedAt, number, title, url, author, viewerDidAuthor }) =>
        mergeCommit
          ? [
              {
                ...{ number, title, url, at: Date.parse(mergedAt), mergeCommit },
                ...(author && { author: author.login }),
                ...(viewerDidAuthor && { mine: true as const }),
              },
            ]
          : [],
      )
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
        ...(typeof first === 'object' ? { version: first } : {}),
        whole: first !== 'unknown' && suites.length === totalCount && isNamed,
      });
    }

    const all = tags.findLast(({ name }) => !isBeta(name));
    const beta = tags.findLast(({ name }) => isBeta(name));
    const isNewer = beta && (!all || beta.at > all.at);
    const versions = {
      ...(all && { all: version(all.name) }),
      ...(isNewer && { beta: version(beta.name) }),
    };
    return { list, versions, rate: graphqlRate(answer.body) };
  };
}
