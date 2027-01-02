import { COUNTED_EVENTS, type Facts, type Told, type Workflow } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Answer, type Gh } from './gh.ts';
import { everyPage, nodeOf, type Page } from './graphql.ts';
import { mayGoRound, protectionOf, rulesetsOf, type UpdateRule } from './protection.ts';
import { graphqlRate, restRate, type Spent } from './rate.ts';
import { readWorkflow, type Entry } from './workflow-signs.ts';

/** How GitHub is asked of a repository: by its numbers, never by its name. */
export interface Ids {
  readonly id: number;
  readonly nodeId: string;
}

interface ProfileNode {
  readonly databaseId: number;
  readonly nameWithOwner: string;
  readonly viewerPermission: string;
  readonly squashMergeAllowed: boolean;
  readonly mergeCommitAllowed: boolean;
  readonly rebaseMergeAllowed: boolean;
  readonly defaultBranchRef: { readonly name: string } | null;
  readonly ref: { readonly refUpdateRule: UpdateRule | null } | null;
  readonly tags: { readonly totalCount: number };
  readonly releases: { readonly totalCount: number };
  readonly root: { readonly entries?: readonly { readonly name: string }[] } | null;
  readonly flows: { readonly entries?: readonly Entry[] } | null;
}

const RELEASE_FILES = [
  /^\.releaserc(\..+)?$/,
  /^release\.config\..+$/,
  /^\.goreleaser\.ya?ml$/,
  /^\.release-it\..+$/,
  /^release-please-config\.json$/,
  /^\.changeset$/,
];

const PER_PAGE = 100;

/** Follows the pages to the last. Undefined when one of them is not a list. */
async function everyRest(
  read: (page: number) => Promise<Answer>,
  listIn: (body: unknown) => unknown,
): Promise<{ readonly list: readonly unknown[] } | { readonly refused: Answer }> {
  const list: unknown[] = [];
  for (let page = 1; ; page += 1) {
    const answer = await read(page);
    const found = answer.status === 200 ? listIn(answer.body) : undefined;
    if (!Array.isArray(found)) return { refused: answer };
    list.push(...(found as unknown[]));
    if (found.length < PER_PAGE) return { list };
  }
}

function accountOf(permission: string): Facts['account'] {
  if (permission === 'ADMIN') return 'administrator';
  return ['MAINTAIN', 'WRITE'].includes(permission) ? 'write' : 'none';
}

function baseOf(answer: Answer, name: string): Facts['base'] {
  if (answer.status === 404) return { name, is: 'gone' };
  const { name: now } = answer.body as { name?: unknown };
  if (answer.status !== 200 || typeof now !== 'string') throw new GhFailure('unexpected');
  // GitHub answers to an old name with the data of the new one: only the name tells.
  return now === name ? { name, is: 'there' } : { name, is: 'renamed', to: now };
}

/** The list of GitHub says only what is turned off: it also has workflows that are not there. */
function workflowsOf(
  entries: readonly Entry[],
  base: string,
  listed: Awaited<ReturnType<typeof everyRest>>,
): Told<Workflow[]> {
  if ('refused' in listed) return { told: false };
  const off = new Set(
    (listed.list as { path: string; state: string }[])
      .filter(({ state }) => state.startsWith('disabled'))
      .map(({ path }) => path),
  );
  const value = entries.flatMap((entry) => {
    const read = readWorkflow(entry, base);
    return read ? [{ ...read, off: off.has(read.path) }] : [];
  });
  return { told: true, value };
}

export async function readProfile(
  gh: Gh,
  { id, nodeId }: Ids,
  base: string,
): Promise<{
  readonly name: string;
  readonly facts: Facts;
  /** Whether the person may merge without an approval. Not there when GitHub does not tell. */
  readonly mayGoRound?: boolean;
  readonly spent: Spent;
}> {
  const answers: Answer[] = [];
  const askRest = async (call: calls.Call) => {
    const answer = await gh.ask(call);
    answers.push(answer);
    return answer;
  };
  const [told, branch, classic, rules, listed] = await Promise.all([
    gh.ask(calls.profile(nodeId, base)),
    askRest(calls.branch(id, base)),
    askRest(calls.protection(id, base)),
    everyRest(
      (page) => askRest(calls.rules(id, base, page)),
      (body) => body,
    ),
    everyRest(
      (page) => askRest(calls.workflows(id, page)),
      (body) => (body as { workflows?: unknown }).workflows,
    ),
  ]);
  const node = nodeOf(told) as ProfileNode;
  if (node.databaseId !== id) throw new GhFailure('not found');

  const allowed = [
    ...(node.squashMergeAllowed ? (['squash'] as const) : []),
    ...(node.mergeCommitAllowed ? (['merge'] as const) : []),
    ...(node.rebaseMergeAllowed ? (['rebase'] as const) : []),
  ];
  const known = {
    base: baseOf(branch, base),
    defaultBranch: node.defaultBranchRef?.name ?? base,
    account: accountOf(node.viewerPermission),
    tags: node.tags.totalCount,
    releases: node.releases.totalCount,
  };
  const rulesets = await Promise.all(
    rulesetsOf(rules).map(async (one) =>
      one === undefined ? undefined : await askRest(calls.ruleset(id, one)),
    ),
  );
  const may = mayGoRound(known.account, classic, rulesets);
  const name = node.nameWithOwner;
  const spent = { graphql: graphqlRate(told.body), rest: restRate(answers) };
  if (known.base.is !== 'there') {
    return {
      name,
      spent,
      facts: {
        ...known,
        protection: 'unknown',
        ways: { list: allowed, whole: false },
        checks: { list: [], whole: false },
        approvals: { count: 0, whole: false },
        upToDate: { told: false },
        unhandled: { list: [], whole: false },
        workflows: { told: false },
        releaseFiles: [],
      },
    };
  }
  const files = (node.root?.entries ?? []).map((entry) => entry.name);
  return {
    name,
    spent,
    ...(may === undefined ? {} : { mayGoRound: may }),
    facts: {
      ...known,
      ...protectionOf({
        allowed,
        classic,
        rules,
        branch: branch.body,
        updateRule: node.ref?.refUpdateRule ?? undefined,
      }),
      workflows: workflowsOf(node.flows?.entries ?? [], base, listed),
      releaseFiles: files.filter((file) => RELEASE_FILES.some((shape) => shape.test(file))),
    },
  };
}

export async function readBranches(gh: Gh, { nodeId }: Ids): Promise<string[]> {
  const nodes = await everyPage(async (after) => {
    const node = nodeOf(await gh.ask(calls.branches(nodeId, after)));
    return (node as { refs: Page<{ name: string }> }).refs;
  });
  return nodes.map(({ name }) => name);
}

/** What is seen on the latest pull requests: what the person can add to the checks that count too. */
export interface Seen {
  /** The newest first. */
  readonly titles: readonly string[];
  readonly names: readonly string[];
  /** The names of the Apps, by their number. */
  readonly apps: Readonly<Record<number, string>>;
}

type SeenCheck =
  | { readonly __typename: 'StatusContext'; readonly context: string }
  | {
      readonly __typename: 'CheckRun';
      readonly name: string;
      readonly checkSuite: {
        readonly app: { readonly databaseId: number; readonly name: string } | null;
        readonly workflowRun: { readonly event: string } | null;
      } | null;
    };

interface SeenNode {
  readonly pullRequests: {
    readonly nodes: readonly {
      readonly title: string;
      readonly commits: {
        readonly nodes: readonly {
          readonly commit: {
            readonly statusCheckRollup: {
              readonly contexts: { readonly nodes: readonly SeenCheck[] };
            } | null;
          };
        }[];
      };
    }[];
  };
}

export async function readSeen(gh: Gh, { nodeId }: Ids, base: string): Promise<Seen> {
  const node = nodeOf(await gh.ask(calls.seenChecks(nodeId, base))) as SeenNode;
  const names = new Set<string>();
  const apps: Record<number, string> = {};
  for (const { commits } of node.pullRequests.nodes) {
    for (const check of commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []) {
      if (check.__typename === 'StatusContext') {
        names.add(check.context);
        continue;
      }
      const { app, workflowRun } = check.checkSuite ?? {};
      if (app) apps[app.databaseId] = app.name;
      // No run of a workflow: it is the check of an App, which counts.
      if (!workflowRun || COUNTED_EVENTS.has(workflowRun.event)) names.add(check.name);
    }
  }
  return {
    titles: node.pullRequests.nodes.map(({ title }) => title),
    names: [...names].sort((one, other) => one.localeCompare(other)),
    apps,
  };
}
