import { createHash } from 'node:crypto';
import {
  findPrivate,
  isProtected,
  notPublic,
  SEND_STEPS,
  UPDATE_STEPS,
  type ActFor,
  type Failure,
  type Made,
  type PrivateIn,
  type RunTrouble,
  type SendStep,
} from '@monster-oven/core';
import type { ActKind, Did } from './acts.ts';
import { baseSince } from './base-since.ts';
import * as calls from './calls.ts';
import { GhFailure, type Answer, type Gh } from './gh.ts';
import { nodeOf } from './graphql.ts';
import { failureOf, NOT_DONE } from './issues.ts';
import { proven, type Outgoing } from './outgoing.ts';
import { readIssue } from './read-issue.ts';
import type { Ids } from './read-profile.ts';
import { fields, id, isSha, text } from './shapes.ts';
import type { IssueBox } from './trial-box.ts';

/** The person's yes to send a change, in the journal. */
export const SEND_CHANGE = 'send change';
/** The same, for one whose pull request is open already. */
export const UPDATE_PULL = 'update pull';
export const ACTS: Readonly<Record<SendStep, string>> = {
  branch: 'create branch',
  commit: 'create commit',
  pull: 'open pull request',
  update: 'update branch',
};

/** A file of a change, by git's own name for it. One that is deleted has none. */
export interface NamedFile {
  readonly path: string;
  readonly blob?: string;
}

/** A change that is ready, as it is public from now on. */
export interface Ready {
  /** Of the work, which the branch has in its name. */
  readonly id: string;
  /** Of the issue. */
  readonly number: number;
  /** Of its repository. */
  readonly name: string;
  readonly base: string;
  /** From which the work began. */
  readonly commit: string;
  /** What was checked. */
  readonly tree: string;
  /** Of the files as they came. One of before this was kept has none. */
  readonly copied?: string | undefined;
  /** Those that the person sees. */
  readonly files: readonly { readonly path: string }[];
  readonly title: string;
  readonly body: string;
  /** Its pull request, with this `number`, is open: the last commit of its branch. */
  readonly head?: string | undefined;
}

/** What is known of a change before it goes out. */
export interface Weighed {
  readonly branch: string;
  readonly files: readonly NamedFile[];
  readonly found: readonly PrivateIn[];
}

/** What the acts ask of the works, which are made after them. */
export interface ToSend extends Omit<Ready, 'files'>, Weighed {
  readonly repository: Ids;
  /** As it was read for this work. */
  readonly issue: { readonly title: string; readonly body: string };
  /** That the person saw when they said yes. */
  readonly account: string;
  /** Whether it is still to be sent. Its repository can have been taken off meanwhile. */
  readonly isWanted: boolean | 'unreachable';
}
export interface Sendings {
  of: (run: string) => ToSend | undefined;
  /** The program is closing: what cannot be read now has not failed. */
  isClosing: boolean;
  /** Why the last act was not done: the journal keeps no more than that it was not. */
  readonly troubles: Map<string, RunTrouble>;
  /** Why GitHub could not say whether it is there, until it says it. */
  readonly unanswered: Map<string, Failure>;
  /** A write has left, or may have before this start, and it is not known yet what it did. */
  readonly left: Set<string>;
  /** What the last look at GitHub found of each. */
  readonly seen: Map<string, Made | undefined>;
  /** How many answers of its last act said neither yes nor no, and what the last of them was. */
  readonly unclear: Map<
    string,
    { readonly of: SendStep; readonly times: number; readonly last: RunTrouble }
  >;
}
export const createSendings = (): Sendings => ({
  of: () => undefined,
  isClosing: false,
  ...{ troubles: new Map(), unanswered: new Map(), unclear: new Map() },
  ...{ left: new Set(), seen: new Map() },
});
/** With a new yes nothing holds of what was said for the one before. */
export function beginAgain(sendings: Sendings, run: string): void {
  const { troubles, unanswered, unclear, left, seen } = sendings;
  for (const one of [troubles, unanswered, unclear, left, seen]) one.delete(run);
}

/** Of all that the person says yes to. */
export const fingerprint = (
  what: Omit<Ready, 'files'> & Pick<ToSend, 'branch' | 'account'>,
): string => {
  const { tree, commit, base, branch, title, body, account, head } = what;
  const all = [tree, commit, base, branch, title, body, account];
  return createHash('sha256')
    .update(JSON.stringify(head === undefined ? all : [...all, head]))
    .digest('hex');
};

const PLAIN = '100644';
/** A program or a link, before or after. GitHub would have it as a file like the others. */
export const isNotPlain = ({ before, after }: Outgoing): boolean =>
  [before, after].some((one) => one !== undefined && one.mode !== PLAIN);

/**
 * The files of a change as the program checked them, each proven, or why they cannot go out. What
 * can be said to GitHub of a file is its name and its bytes alone.
 */
export async function checkedFiles(
  box: Pick<IssueBox, 'outgoing'>,
  { id, tree, copied, files }: Pick<Ready, 'id' | 'tree' | 'copied' | 'files'>,
): Promise<{ readonly files: readonly Outgoing[] } | { readonly trouble: RunTrouble }> {
  const told = await box.outgoing(id, tree);
  if (told.base !== (copied ?? told.base)) throw new Error('Not what came');
  const out = proven(told, tree);
  const pathsOf = (ones: readonly { readonly path: string }[]) => ones.map(({ path }) => path);
  const same = (ones: readonly { readonly path: string }[]) => JSON.stringify(pathsOf(ones).sort());
  if (same(out) !== same(files)) throw new Error('Not what was shown');
  const untouchable = pathsOf(out.filter(isProtected));
  if (untouchable.length > 0) return { trouble: { why: 'protected', files: untouchable } };
  const odd = pathsOf(out.filter(isNotPlain));
  if (odd.length > 0) return { trouble: { why: 'cannot send', of: 'mode', files: odd } };
  return { files: out };
}

interface InTree {
  readonly path: string;
  readonly mode: string;
  readonly sha: string;
  readonly type: string;
}

/** These files as GitHub has them in a commit. */
async function inCommit(
  gh: Pick<Gh, 'ask'>,
  repository: number,
  commit: string,
  paths: readonly string[],
): Promise<ReadonlyMap<string, InTree>> {
  async function read(call: calls.Call) {
    const { status, body } = await gh.ask(call);
    const { truncated, tree } = (body ?? {}) as { truncated?: boolean; tree?: readonly InTree[] };
    if (status === 404) throw new GhFailure('not found');
    if (status !== 200 || !Array.isArray(tree)) throw new GhFailure('unexpected');
    const all = new Map((tree as readonly InTree[]).map((one) => [one.path, one]));
    return { isWhole: truncated === false, all };
  }
  const { isWhole, all } = await read(calls.tree(repository, commit));
  if (isWhole) return all;

  // Too many for one answer: only the folders on the way to them, one by one.
  const folders = new Map<string, ReadonlyMap<string, InTree>>();
  async function inFolder(name: string, file: string): Promise<InTree | undefined> {
    let folder = folders.get(name);
    if (!folder) {
      const one = await read(calls.folder(repository, name));
      if (!one.isWhole) throw new GhFailure('unexpected');
      folder = one.all;
      folders.set(name, folder);
    }
    return folder.get(file);
  }
  const found = new Map<string, InTree>();
  for (const path of paths) {
    let one: InTree | undefined = { path: '', mode: '', sha: commit, type: 'tree' };
    for (const part of path.split('/')) {
      one = one?.type === 'tree' ? await inFolder(one.sha, part) : undefined;
    }
    if (one) found.set(path, one);
  }
  return found;
}

/**
 * Those that GitHub has otherwise than the copy that came from it: its archive leaves out some files
 * and writes in others, as the repository asks. Sent back, they would undo what is there.
 */
async function rewritten(
  gh: Pick<Gh, 'ask'>,
  repository: number,
  commit: string,
  files: readonly Outgoing[],
): Promise<readonly string[]> {
  const paths = files.map(({ path }) => path);
  const there = await inCommit(gh, repository, commit, paths);
  const isSame = ({ path, before }: Outgoing) => {
    const one = there.get(path);
    return one?.sha === before?.blob && one?.mode === before?.mode;
  };
  return files.filter((file) => !isSame(file)).map(({ path }) => path);
}

/** With the words of a name apart, or the search would see one long word. */
const apart = (name: string) => `${name}\n${name.replaceAll(/[-_/.]/g, ' ')}`;
const NEW_LINE = /\r?\n/;
/** The lines that were not there before. What is there already is public, or is not ours to say. */
function newWords({ path, before, after }: Outgoing): string {
  const old = new Set(before?.bytes.toString().split(NEW_LINE));
  const lines = after?.bytes.toString().split(NEW_LINE) ?? [];
  return [...(before ? [] : [apart(path)]), ...lines.filter((line) => !old.has(line))].join('\n');
}

/** Looks at all that would be public, before anybody is asked to send it. */
export async function weigh(
  { box, gh, own }: Pick<SendOptions, 'box' | 'gh'> & { readonly own: readonly string[] },
  ready: Ready,
  { repository, branch }: { readonly repository: number; readonly branch: string },
): Promise<Weighed | { readonly trouble: RunTrouble }> {
  const checked = await checkedFiles(box, ready);
  if ('trouble' in checked) return checked;
  const { files } = checked;
  let other: readonly string[];
  try {
    other = await rewritten(gh, repository, ready.commit, files);
  } catch (error) {
    if (!(error instanceof GhFailure)) throw error;
    return { trouble: { why: 'github', failure: failureOf(error) } };
  }
  if (other.length > 0) {
    return { trouble: { why: 'cannot send', of: 'rewritten', files: other } };
  }
  const { name, title, body, head } = ready;
  const ours = notPublic(own, name);
  const places = [
    // Those of a pull request that is open are public already, and stay as they are.
    ...(head === undefined
      ? ([
          { where: 'title', words: title },
          { where: 'text', words: body },
          { where: 'branch', words: apart(branch) },
        ] as const)
      : []),
    ...files.map((file) => ({ where: 'file', path: file.path, words: newWords(file) }) as const),
  ];
  return {
    branch,
    files: files.map(({ path, after }) => ({ path, ...(after && { blob: after.blob }) })),
    found: places
      .map(({ words, ...place }) => ({ ...place, found: findPrivate(words, ours) }))
      .filter(({ found }) => found.length > 0),
  };
}

interface SentNode {
  readonly databaseId: number;
  readonly ref: {
    readonly id: string;
    readonly target: {
      readonly oid: string;
      readonly parents?: { readonly nodes: readonly { readonly oid: string }[] };
    };
  } | null;
  readonly pullRequests: {
    readonly nodes: readonly { readonly number: number; readonly isCrossRepository: boolean }[];
  };
}

/** A file that is different, as GitHub says it. */
export interface CommitFile {
  readonly filename: string;
  readonly sha: string | null;
  readonly status: string;
  readonly previous_filename?: string;
}
interface CommitBody {
  readonly files?: readonly CommitFile[];
}

/** Git's own name for each file as it is after. One that is deleted has none. */
export function changedBy(files: readonly CommitFile[]): ReadonlyMap<string, string | undefined> {
  const all = new Map<string, string | undefined>();
  for (const { filename, sha, status: how, previous_filename: old } of files) {
    if (how === 'renamed' && old !== undefined) all.set(old, undefined);
    all.set(filename, how === 'removed' ? undefined : (sha ?? ''));
  }
  return all;
}

interface SendOptions {
  readonly gh: Pick<Gh, 'ask'>;
  readonly box: Pick<IssueBox, 'outgoing'>;
  readonly sendings: Sendings;
}
interface Input {
  readonly repository: number;
  readonly run: string;
}

/** What is there of a change: nothing, its branch alone, its commit too, or something else. */
type There =
  | { readonly is: 'nothing' | 'not ours' }
  | { readonly is: 'branch'; readonly ref: string }
  | { readonly is: 'commit'; readonly commit: string };

interface Seen {
  readonly there: There;
  readonly pull: number | undefined;
  /** Who `gh` is signed in to GitHub as. */
  readonly account: string;
}

/** An answer that says that GitHub did it has these. */
const isCreatedPull = fields({ number: id });
/** GitHub's own words, and not the whole of a page that is not its own. */
const MOST_SAID = 300;
/** After so many answers that say neither yes nor no, one after the other, it is not asked again. */
const MOST_UNCLEAR = 3;
/** With these GitHub does not say whether it did it. */
const ITS_FAULT = new Set<unknown>([undefined, 'INTERNAL', 'SERVICE_UNAVAILABLE']);

/** What GitHub has of a change. */
export async function lookFor(gh: Pick<Gh, 'ask'>, what: ToSend): Promise<Seen> {
  const answer = await gh.ask(calls.sent(what.repository.nodeId, what.branch));
  const node = nodeOf(answer) as SentNode;
  const { viewer } = (answer.body as { data: { viewer?: { login?: unknown } } }).data;
  if (node.databaseId !== what.repository.id) throw new GhFailure('not found');
  if (!text(viewer?.login)) throw new GhFailure('unexpected');
  const pull = node.pullRequests.nodes.find((one) => !one.isCrossRepository)?.number;
  return { there: await thereOf(gh, what, node.ref), pull, account: viewer.login };
}

async function thereOf(gh: Pick<Gh, 'ask'>, what: ToSend, ref: SentNode['ref']): Promise<There> {
  if (!ref) return { is: 'nothing' };
  const { oid, parents } = ref.target;
  if (what.head !== undefined) {
    if (oid === what.head) return { is: 'branch', ref: ref.id };
    const before = parents?.nodes.map((one) => one.oid) ?? [];
    const isMerge = JSON.stringify(before) === JSON.stringify([what.head, what.commit]);
    return isMerge && (await hasThem(gh, what, oid))
      ? { is: 'commit', commit: oid }
      : { is: 'not ours' };
  }
  if (oid === what.commit) return { is: 'branch', ref: ref.id };
  const [parent, ...others] = parents?.nodes ?? [];
  if (parent?.oid !== what.commit || others.length > 0) return { is: 'not ours' };
  return (await hasOurFiles(gh, what, oid)) ? { is: 'commit', commit: oid } : { is: 'not ours' };
}

/** The files of a commit, and no other, as they were checked. */
async function hasOurFiles(
  gh: Pick<Gh, 'ask'>,
  { repository, files }: ToSend,
  commit: string,
): Promise<boolean> {
  const { status, body } = await gh.ask(calls.commit(repository.id, commit));
  const { files: changed } = (body ?? {}) as CommitBody;
  if (status !== 200 || !changed) throw new GhFailure('unexpected');
  const all = changedBy(changed);
  return (
    all.size === files.length &&
    files.every(({ path, blob }) => all.has(path) && all.get(path) === blob)
  );
}

/** Of a commit with two before it GitHub says what is different from the first alone. */
async function hasThem(
  gh: Pick<Gh, 'ask'>,
  { repository, files }: ToSend,
  commit: string,
): Promise<boolean> {
  const paths = files.map(({ path }) => path);
  const there = await inCommit(gh, repository.id, commit, paths);
  return files.every(({ path, blob }) => there.get(path)?.sha === blob);
}

/** What is there of it, when there is no pull request. */
export const madeIn = ({ there: { is } }: Seen): Made | undefined =>
  is === 'branch' || is === 'commit' ? is : undefined;

/**
 * The three acts that take a change to GitHub: a branch, one commit and a pull request. They follow
 * one yes of the person, each after the one before. The branch has the id of the work in its name:
 * what is there with that name is the program's own, or nobody's.
 *
 * The fourth follows another yes: in the branch of a pull request that is open it puts one commit,
 * which comes after the last one that is there and after the base.
 */
export function sendKinds({ gh, box, sendings }: SendOptions): readonly ActKind<Input>[] {
  async function look(what: ToSend): Promise<Seen> {
    const seen = await lookFor(gh, what);
    sendings.seen.set(what.id, what.head === undefined ? madeIn(seen) : undefined);
    return seen;
  }

  /** Why it is not to be written any more. What was read of all this here can be a minute old. */
  async function notNow(what: ToSend, account: string): Promise<RunTrouble | undefined> {
    const { repository, number, issue, commit, base } = what;
    if (account !== what.account) return { why: 'other account', account };
    if (what.head === undefined) {
      const now = await readIssue(gh, repository, number);
      if (!now) return { why: 'issue closed' };
      if (now.title !== issue.title || now.body !== issue.body) {
        return { why: 'other now', than: 'text' };
      }
    } else {
      const { status, body } = await gh.ask(calls.pullEnd(repository.id, number));
      if (status !== 200) throw new GhFailure(status === 404 ? 'not found' : 'unexpected');
      const now = (body ?? {}) as PullBody;
      if (now.state !== 'open') return { why: 'pull closed' };
      if (now.base?.ref !== base) return { why: 'other now', than: 'base' };
    }
    // What was taken out of the base would come back with the commit of the beginning.
    const since = await baseSince(gh, { repository: repository.id, base, commit });
    return typeof since === 'string' ? undefined : since;
  }

  interface Step {
    /** What it makes, when it is there already. */
    found(seen: Seen): Did | undefined;
    /** What GitHub is asked for, or why it cannot be. */
    call(what: ToSend, there: There): Promise<calls.Call | Not> | calls.Call | Not;
    made(answer: Answer): boolean;
  }
  interface Not {
    readonly trouble: RunTrouble;
  }
  /** What the act before this one made is not there as it was. */
  const notAsLeft = ({ is }: There): Not => ({
    trouble: { why: is === 'not ours' ? is : 'branch gone' },
  });

  /** Makes what the branch is to have. Nobody sees any of it until the branch has it. */
  async function merged(what: ToSend, head: string): Promise<{ readonly commit: string } | Not> {
    const checked = await checkedFiles(box, what);
    if ('trouble' in checked) return checked;
    const { repository, commit, base, branch } = what;
    let refused: Not | undefined;
    /** Undefined when GitHub has said no. */
    async function made(call: calls.Call): Promise<string | undefined> {
      if (refused) return undefined;
      const answer = await gh.ask(call);
      const { sha } = (answer.body ?? {}) as { sha?: unknown };
      if (answer.status === 201 && isSha(sha)) return sha as string;
      const { is, said } = refusalOf(answer);
      if (is !== 'refused') throw new GhFailure('unexpected');
      refused = {
        trouble: { why: 'not taken', of: 'update', ...(said !== undefined && { said }) },
      };
      return undefined;
    }

    const files: NamedFile[] = [];
    for (const { path, after } of checked.files) {
      const blob = after && (await made(calls.createBlob(repository.id, after.bytes)));
      if (!refused && blob !== after?.blob) throw new Error('Not what was checked');
      files.push({ path, ...(blob !== undefined && { blob }) });
    }
    const { status, body } = await gh.ask(calls.bareCommit(repository.id, commit));
    const { tree: on } = (body ?? {}) as { tree?: { sha?: unknown } | null };
    if (status !== 200 || !isSha(on?.sha)) throw new GhFailure('unexpected');
    const tree = await made(calls.createTree(repository.id, on?.sha as string, files));
    const one = await made(
      calls.createMerge(repository.id, {
        message: `Merge branch '${base}' into ${branch}`,
        ...{ tree: tree ?? '', parents: [head, commit] },
      }),
    );
    return refused ?? { commit: one ?? '' };
  }

  const STEPS: Readonly<Record<SendStep, Step>> = {
    branch: {
      found: ({ there }) =>
        there.is === 'branch' || there.is === 'commit' ? { outcome: 'done' } : undefined,
      call: (what, there) =>
        there.is === 'nothing'
          ? calls.createBranch(what.repository.id, what.branch, what.commit)
          : notAsLeft(there),
      made: ({ status }) => status === 201,
    },
    commit: {
      found: ({ there }) =>
        there.is === 'commit' ? { outcome: 'done', found: { commit: there.commit } } : undefined,
      async call(what, there) {
        if (there.is !== 'branch') return notAsLeft(there);
        const checked = await checkedFiles(box, what);
        if ('trouble' in checked) return checked;
        return calls.createCommit({
          ...{ branch: there.ref, after: what.commit, title: what.title },
          files: checked.files.map(({ path, after }) => ({
            path,
            ...(after && { bytes: after.bytes }),
          })),
        });
      },
      made: ({ body }) => {
        const { data } = (body ?? {}) as {
          data?: { createCommitOnBranch?: { commit?: { oid?: unknown } } | null } | null;
        };
        return text(data?.createCommitOnBranch?.commit?.oid);
      },
    },
    pull: {
      found: ({ pull }) => (pull === undefined ? undefined : { outcome: 'done', found: { pull } }),
      call: ({ repository, title, body, branch, base }, there) =>
        there.is === 'commit'
          ? calls.openPull(repository.id, { title, body, head: branch, base })
          : notAsLeft(there),
      made: ({ status, body }) => status === 201 && isCreatedPull(pickNumber(body)),
    },
    update: {
      found: ({ there }) =>
        there.is === 'commit' ? { outcome: 'done', found: { commit: there.commit } } : undefined,
      async call(what, there) {
        // With its branch GitHub closes the pull request too.
        if (there.is !== 'branch' || what.head === undefined) return moved(there);
        const made = await merged(what, what.head);
        if ('trouble' in made) return made;
        return calls.moveBranch(what.repository.id, what.branch, made.commit);
      },
      made: ({ status }) => status === 200,
    },
  };
  const moved = ({ is }: There): Not => ({
    trouble: { why: is === 'nothing' ? 'pull closed' : 'branch moved' },
  });

  async function make(of: SendStep, run: string): Promise<Did> {
    const step = STEPS[of];
    const failed = (trouble: RunTrouble): Did => {
      sendings.troubles.set(run, trouble);
      sendings.unclear.delete(run);
      return { outcome: 'failed', reason: 'refused' };
    };
    // Nothing was asked of GitHub yet: a program that closes does it when it is open again.
    const notRead = (trouble: RunTrouble) => (sendings.isClosing ? 'unclear' : failed(trouble));
    const notWanted = { why: 'not listed' } as const;
    const first = sendings.of(run);
    if (!first) return failed(notWanted);
    let call: calls.Call;
    try {
      // Also before the first try: a journal that was set aside has lost what was done.
      const seen = await look(first);
      sendings.left.delete(run);
      const there = step.found(seen);
      if (there) return there;
      // The world was asked after each of them, so nothing of them is there.
      const before = sendings.unclear.get(run);
      if (before?.of === of && before.times >= MOST_UNCLEAR) return failed(before.last);
      const asked = await step.call(first, seen.there);
      if ('trouble' in asked) return failed(asked.trouble);
      const trouble = await notNow(first, seen.account);
      if (trouble) return failed(trouble);
      call = asked;
    } catch (error) {
      if (!(error instanceof GhFailure)) return notRead({ why: 'unexpected' });
      return notRead({ why: 'github', failure: failureOf(error) });
    }
    // Asked only now: GitHub and the container can have taken long to answer.
    const what = sendings.of(run);
    if (what?.isWanted !== true) return failed(notWanted);

    const notClear = (last: RunTrouble): Did => {
      const before = sendings.unclear.get(run);
      const times = before?.of === of ? before.times + 1 : 1;
      sendings.unclear.set(run, { of, times, last });
      return 'unclear';
    };
    let answer: Answer;
    sendings.left.add(run);
    try {
      answer = await gh.ask(call);
    } catch (error) {
      const failure =
        error instanceof GhFailure ? failureOf(error) : { kind: 'unexpected' as const };
      if (NOT_DONE.has(failure.kind)) return failed({ why: 'github', failure });
      return failure.kind === 'no network' ? 'unclear' : notClear({ why: 'github', failure });
    }
    const { is, said } = refusalOf(answer);
    const notTaken = { why: 'not taken', of, ...(said === undefined ? {} : { said }) } as const;
    if (!step.made(answer) && is === 'unclear') return notClear(notTaken);
    try {
      // What it says that it did is looked at too, and one that it refused can be there since a
      // request that was thought to be lost.
      const seen = await look(what);
      const there = step.found(seen);
      if (there) return there;
      // Another commit came first. With the one of here after it GitHub would have lost it.
      if (of === 'update' && seen.there.is !== 'branch') return failed(moved(seen.there).trouble);
    } catch {
      return 'unclear';
    }
    return step.made(answer) ? 'unclear' : failed(notTaken);
  }

  const isDone = (of: SendStep, acts: readonly ActFor[]) =>
    acts.some(({ kind, outcome }) => kind === ACTS[of] && outcome === 'done');

  const all = [
    ...SEND_STEPS.map((of, at) => ({ of, after: SEND_CHANGE, before: SEND_STEPS[at - 1] })),
    ...UPDATE_STEPS.map((of) => ({ of, after: UPDATE_PULL, before: undefined })),
  ];
  return all.map(({ of, after, before }) => ({
    name: ACTS[of],
    after,
    on: ({ repository, run }) => ({ repository, what: 'task', id: run }),
    inputOf: ({ on }) => ({ repository: on.repository, run: String(on.id) }),
    stillMeant({ on, text: read }, acts) {
      const what = sendings.of(String(on.id));
      if (!what) return Promise.resolve(false);
      if (fingerprint(what) !== read || what.isWanted === false) return Promise.resolve('never');
      if (before !== undefined && !isDone(before, acts)) return Promise.resolve(false);
      return Promise.resolve(what.isWanted);
    },

    async do({ run }) {
      const did = await make(of, run);
      if (did !== 'unclear') sendings.left.delete(run);
      return did;
    },

    async ask({ on }) {
      const run = String(on.id);
      const what = sendings.of(run);
      if (!what) return 'cannot tell';
      try {
        const did = STEPS[of].found(await look(what));
        sendings.unanswered.delete(run);
        if (did === undefined || did === 'unclear' || did.outcome !== 'done') {
          return { happened: false };
        }
        return { happened: true, ...(did.found && { found: did.found }) };
      } catch (error) {
        if (error instanceof GhFailure) sendings.unanswered.set(run, failureOf(error));
        throw error;
      }
    },
  }));
}

const pickNumber = (body: unknown) => ({ number: (body as { number?: unknown } | null)?.number });

interface PullBody {
  readonly state?: unknown;
  readonly base?: { readonly ref?: unknown } | null;
}

interface Said {
  readonly message?: unknown;
  readonly type?: unknown;
}

/** Whether GitHub said no, and its words. With GraphQL a no has the status of a yes. */
function refusalOf({ status, body }: Answer): {
  readonly is: 'refused' | 'unclear';
  readonly said?: string;
} {
  const { message, errors } = (body ?? {}) as {
    message?: unknown;
    errors?: unknown;
  };
  const first = Array.isArray(errors) ? (errors as readonly Said[])[0] : undefined;
  const words = [message, first?.message].filter(text).join(' ').slice(0, MOST_SAID);
  const isNo = status === 200 ? first && !ITS_FAULT.has(first.type) : status >= 400 && status < 500;
  return { is: isNo ? 'refused' : 'unclear', ...(words === '' ? {} : { said: words }) };
}
