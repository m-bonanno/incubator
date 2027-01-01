import { createHash } from 'node:crypto';
import {
  findPrivate,
  isProtected,
  notPublic,
  SEND_STEPS,
  type ActFor,
  type Failure,
  type PrivateIn,
  type RunTrouble,
  type SendStep,
} from '@monster-oven/core';
import type { ActKind, Did } from './acts.ts';
import * as calls from './calls.ts';
import { GhFailure, type Answer, type Gh } from './gh.ts';
import { nodeOf } from './graphql.ts';
import { failureOf, NOT_DONE } from './issues.ts';
import { proven, type Outgoing } from './outgoing.ts';
import { readIssue } from './read-issue.ts';
import type { Ids } from './read-profile.ts';
import { fields, id, text } from './shapes.ts';
import type { IssueBox } from './trial-box.ts';

/** The person's yes to send a change, in the journal. */
export const SEND_CHANGE = 'send change';
export const ACTS: Readonly<Record<SendStep, string>> = {
  branch: 'create branch',
  commit: 'create commit',
  pull: 'open pull request',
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
  /** Those that the person sees. */
  readonly files: readonly { readonly path: string }[];
  readonly title: string;
  readonly body: string;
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
  /** Whether it is still to be sent. Its repository can have been taken off meanwhile. */
  readonly isWanted: boolean | 'unreachable';
}
export interface Sendings {
  of: (run: string) => ToSend | undefined;
  /** Why the last act was not done: the journal keeps no more than that it was not. */
  readonly troubles: Map<string, RunTrouble>;
  /** Why GitHub could not say whether it is there, until it says it. */
  readonly unanswered: Map<string, Failure>;
  /** Since when GitHub is being asked for each, by the clock of `performance`. */
  readonly underWay: Map<string, number>;
}
export const createSendings = (): Sendings => ({
  of: () => undefined,
  troubles: new Map(),
  unanswered: new Map(),
  underWay: new Map(),
});

/** Of all that the person says yes to. */
export const fingerprint = (what: Omit<Ready, 'files'> & Pick<Weighed, 'branch'>): string =>
  createHash('sha256')
    .update(JSON.stringify([what.tree, what.commit, what.base, what.branch, what.title, what.body]))
    .digest('hex');

const PLAIN = '100644';
const contentsOf = ({ before, after }: Outgoing) => [before, after].filter((one) => !!one);

/**
 * The files of a change as the program checked them, each proven, or why they cannot go out. What
 * can be said to GitHub of a file is its name and its bytes alone.
 */
export async function checkedFiles(
  box: Pick<IssueBox, 'outgoing'>,
  { id, tree, files }: Pick<Ready, 'id' | 'tree' | 'files'>,
): Promise<{ readonly files: readonly Outgoing[] } | { readonly trouble: RunTrouble }> {
  const out = proven(await box.outgoing(id, tree), tree);
  const pathsOf = (ones: readonly { readonly path: string }[]) => ones.map(({ path }) => path);
  const same = (ones: readonly { readonly path: string }[]) => JSON.stringify(pathsOf(ones).sort());
  if (same(out) !== same(files)) throw new Error('Not what was shown');
  const untouchable = pathsOf(out.filter(isProtected));
  if (untouchable.length > 0) return { trouble: { why: 'protected', files: untouchable } };
  const odd = pathsOf(out.filter((one) => contentsOf(one).some(({ mode }) => mode !== PLAIN)));
  if (odd.length > 0) return { trouble: { why: 'cannot send', of: 'mode', files: odd } };
  return { files: out };
}

interface TreeBody {
  readonly truncated?: boolean;
  readonly tree?: readonly { readonly path: string; readonly mode: string; readonly sha: string }[];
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
  const { status, body } = await gh.ask(calls.tree(repository, commit));
  const { truncated, tree } = (body ?? {}) as TreeBody;
  if (status === 404) throw new GhFailure('not found');
  if (status !== 200 || truncated !== false || !Array.isArray(tree)) {
    throw new GhFailure('unexpected');
  }
  const there = new Map((tree as NonNullable<TreeBody['tree']>).map((one) => [one.path, one]));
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
  const { name, title, body } = ready;
  const ours = notPublic(own, name);
  const places = [
    { where: 'title', words: title },
    { where: 'text', words: body },
    { where: 'branch', words: apart(branch) },
    ...files.map((file) => ({ where: 'file', path: file.path, words: newWords(file) }) as const),
  ] as const;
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

interface CommitBody {
  readonly files?: readonly {
    readonly filename: string;
    readonly sha: string | null;
    readonly status: string;
    readonly previous_filename?: string;
  }[];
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

/** An answer that says that GitHub did it has these. */
const isCreatedPull = fields({ number: id });
/** GitHub's own words, and not the whole of a page that is not its own. */
const MOST_SAID = 300;
/** An answer that says neither yes nor no, so many times one after the other, is a no. */
const MOST_UNCLEAR = 3;
/** With these GitHub does not say whether it did it. */
const ITS_FAULT = new Set<unknown>([undefined, 'INTERNAL', 'SERVICE_UNAVAILABLE']);

/**
 * The three acts that take a change to GitHub: a branch, one commit and a pull request. They follow
 * one yes of the person, each after the one before. The branch has the id of the work in its name:
 * what is there with that name is the program's own, or nobody's.
 */
export function sendKinds({ gh, box, sendings }: SendOptions): readonly ActKind<Input>[] {
  async function look(what: ToSend): Promise<{ there: There; pull: number | undefined }> {
    const node = nodeOf(await gh.ask(calls.sent(what.repository.nodeId, what.branch))) as SentNode;
    if (node.databaseId !== what.repository.id) throw new GhFailure('not found');
    const pull = node.pullRequests.nodes.find((one) => !one.isCrossRepository)?.number;
    return { there: await thereOf(what, node.ref), pull };
  }

  async function thereOf(what: ToSend, ref: SentNode['ref']): Promise<There> {
    if (!ref) return { is: 'nothing' };
    const { oid, parents } = ref.target;
    if (oid === what.commit) return { is: 'branch', ref: ref.id };
    const [parent, ...others] = parents?.nodes ?? [];
    if (parent?.oid !== what.commit || others.length > 0) return { is: 'not ours' };
    return (await hasOurFiles(what, oid)) ? { is: 'commit', commit: oid } : { is: 'not ours' };
  }

  /** The files of a commit, and no other, as they were checked. */
  async function hasOurFiles({ repository, files }: ToSend, commit: string): Promise<boolean> {
    const { status, body } = await gh.ask(calls.commit(repository.id, commit));
    const { files: changed } = (body ?? {}) as CommitBody;
    if (status !== 200 || !changed) throw new GhFailure('unexpected');
    const all = new Map<string, string | undefined>();
    for (const { filename, sha, status: how, previous_filename: old } of changed) {
      if (how === 'renamed' && old !== undefined) all.set(old, undefined);
      all.set(filename, how === 'removed' ? undefined : (sha ?? ''));
    }
    return (
      all.size === files.length &&
      files.every(({ path, blob }) => all.has(path) && all.get(path) === blob)
    );
  }

  /** What was read of it here can be a minute old. One that was closed has no other text. */
  async function hasOtherText({ repository, number, issue }: ToSend): Promise<boolean> {
    const now = await readIssue(gh, repository, number);
    return now !== undefined && (now.title !== issue.title || now.body !== issue.body);
  }

  /** How many answers of each act said neither yes nor no. */
  const unclear = new Map<string, number>();

  interface Step {
    /** What it makes, when it is there already. */
    found(seen: Awaited<ReturnType<typeof look>>): Did | undefined;
    /** What GitHub is asked for, or why it cannot be. */
    call(
      what: ToSend,
      there: There,
    ): Promise<calls.Call | { readonly trouble: RunTrouble }> | calls.Call | NotOurs;
    made(answer: Answer): boolean;
  }
  interface NotOurs {
    readonly trouble: RunTrouble;
  }
  const NOT_OURS = { trouble: { why: 'not ours' } } as const;

  const STEPS: Readonly<Record<SendStep, Step>> = {
    branch: {
      found: ({ there }) =>
        there.is === 'branch' || there.is === 'commit' ? { outcome: 'done' } : undefined,
      call: (what, { is }) =>
        is === 'nothing'
          ? calls.createBranch(what.repository.id, what.branch, what.commit)
          : NOT_OURS,
      made: ({ status }) => status === 201,
    },
    commit: {
      found: ({ there }) =>
        there.is === 'commit' ? { outcome: 'done', found: { commit: there.commit } } : undefined,
      async call(what, there) {
        // Also when somebody has taken the branch away.
        if (there.is !== 'branch') return NOT_OURS;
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
      call: ({ repository, title, body, branch, base }, { is }) =>
        is === 'commit'
          ? calls.openPull(repository.id, { title, body, head: branch, base })
          : NOT_OURS,
      made: ({ status, body }) => status === 201 && isCreatedPull(pickNumber(body)),
    },
  };

  async function make(of: SendStep, run: string): Promise<Did> {
    const step = STEPS[of];
    const failed = (trouble: RunTrouble): Did => {
      sendings.troubles.set(run, trouble);
      unclear.delete(`${run} ${of}`);
      return { outcome: 'failed', reason: 'refused' };
    };
    const notWanted = { why: 'not listed' } as const;
    const first = sendings.of(run);
    if (!first) return failed(notWanted);
    let call: calls.Call;
    try {
      // Also before the first try: a journal that was set aside has lost what was done.
      const seen = await look(first);
      const there = step.found(seen);
      if (there) return there;
      const asked = await step.call(first, seen.there);
      if ('trouble' in asked) return failed(asked.trouble);
      if (of === 'branch' && (await hasOtherText(first))) {
        return failed({ why: 'other now', than: 'text' });
      }
      call = asked;
    } catch (error) {
      if (!(error instanceof GhFailure)) return failed({ why: 'unexpected' });
      return failed({ why: 'github', failure: failureOf(error) });
    }
    // Asked only now: GitHub and the container can have taken long to answer.
    const what = sendings.of(run);
    if (what?.isWanted !== true) return failed(notWanted);

    const notClear = (said?: string): Did => {
      const times = (unclear.get(`${run} ${of}`) ?? 0) + 1;
      unclear.set(`${run} ${of}`, times);
      return times < MOST_UNCLEAR
        ? 'unclear'
        : failed({ why: 'not taken', of, ...(said === undefined ? {} : { said }) });
    };
    let answer: Answer;
    try {
      answer = await gh.ask(call);
    } catch (error) {
      return error instanceof GhFailure && NOT_DONE.has(error.kind)
        ? failed({ why: 'github', failure: failureOf(error) })
        : 'unclear';
    }
    const { is, said } = refusalOf(answer);
    if (!step.made(answer) && is === 'unclear') return notClear(said);
    try {
      // What it says that it did is looked at too, and one that it refused can be there since a
      // request that was thought to be lost.
      const there = step.found(await look(what));
      if (there) {
        unclear.delete(`${run} ${of}`);
        return there;
      }
    } catch {
      return 'unclear';
    }
    return step.made(answer)
      ? 'unclear'
      : failed({ why: 'not taken', of, ...(said === undefined ? {} : { said }) });
  }

  const isDone = (of: SendStep, acts: readonly ActFor[]) =>
    acts.some(({ kind, outcome }) => kind === ACTS[of] && outcome === 'done');

  return SEND_STEPS.map((of, at) => ({
    name: ACTS[of],
    after: SEND_CHANGE,
    on: ({ repository, run }) => ({ repository, what: 'task', id: run }),
    inputOf: ({ on }) => ({ repository: on.repository, run: String(on.id) }),
    stillMeant({ on, text: read }, acts) {
      const what = sendings.of(String(on.id));
      if (!what) return Promise.resolve(false);
      if (fingerprint(what) !== read || what.isWanted === false) return Promise.resolve('never');
      const before = SEND_STEPS[at - 1];
      if (before !== undefined && !isDone(before, acts)) return Promise.resolve(false);
      return Promise.resolve(what.isWanted);
    },

    async do({ run }) {
      sendings.underWay.set(run, performance.now());
      try {
        return await make(of, run);
      } finally {
        sendings.underWay.delete(run);
      }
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
