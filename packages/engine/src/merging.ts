import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  comesOut,
  goesRound,
  holdsBack,
  makesOf,
  thingKey,
  wayOf,
  whyNotMerge,
  type Failure,
  type MergeState,
  type MergeTrouble,
  type Press,
  type PullLook,
  type State,
  type Thing,
} from '@monster-oven/core';
import type { ActKind, Acts, Asked, Did } from './acts.ts';
import * as calls from './calls.ts';
import { GhFailure, type Answer, type Gh } from './gh.ts';
import { failureOf, NOT_DONE } from './issues.ts';
import type { Journal } from './journal.ts';
import { Refusal, type PullNow, type Repositories } from './repositories.ts';
import { text } from './shapes.ts';

/** The person's yes to merge one commit, and the act that follows it. */
export const MERGE_PULL = 'merge pull';

/** What the act and its leader, which is made after it, both know. By the key of the thing. */
export interface Merging {
  now: (repository: number, number: number) => Promise<PullNow>;
  commitOf: (decision: string) => string | undefined;
  /** GitHub's list of what is open is an old one from now on. */
  onMerged: (repository: number) => void;
  /** By the decision: a yes that no request has followed yet. One is enough for one request. */
  readonly presses: Map<string, Press>;
  readonly troubles: Map<string, { readonly commit: string; readonly trouble: MergeTrouble }>;
  /** Those that are done, with the commit that the person said yes to. */
  readonly merged: Map<string, string>;
  /** GitHub's own name for a merge that it does in the background. */
  readonly requests: Map<string, string>;
  /** Why GitHub could not say whether it is done, until it says it. */
  readonly unanswered: Map<string, Failure>;
}
export const createMerging = (): Merging => ({
  now: () => Promise.reject(new Error('Not ready')),
  commitOf: () => undefined,
  onMerged: () => undefined,
  presses: new Map(),
  troubles: new Map(),
  merged: new Map(),
  requests: new Map(),
  unanswered: new Map(),
});

interface Input {
  readonly repository: number;
  readonly number: number;
  readonly commit: string;
  readonly decision: string;
}

const thingOf = ({ repository, number }: Pick<Input, 'repository' | 'number'>): Thing => ({
  ...{ repository, what: 'pull', id: number },
});

/** How long GitHub is waited for, while it merges in the background. */
const MOST_MS = 60_000;
const EVERY_MS = 1_000;
/** After it, that GitHub is still at work says no more than no answer. */
const LONG_MS = 3 * 60_000;
/** GitHub's own words, and not the whole of a page that is not its own. */
const MOST_SAID = 300;

interface Result {
  readonly status?: unknown;
  readonly message?: unknown;
  readonly details?: { readonly uuid?: unknown; readonly message?: unknown } | null;
}
const resultOf = ({ body }: Answer) => (body ?? {}) as Result;
function refusedWith({ details, message = details?.message }: Result): MergeTrouble {
  const said = text(message) ? message.trim().slice(0, MOST_SAID) : '';
  return { why: 'refused', ...(said !== '' && { said }) };
}

/** A merge on GitHub, as an act of the journal. It follows the person's yes to that one commit. */
export function mergeKind(options: {
  readonly gh: Pick<Gh, 'ask'>;
  readonly merging: Merging;
  readonly everyMs?: number;
}): ActKind<Input> {
  const { gh, merging, everyMs = EVERY_MS } = options;
  /** Since when GitHub says that it is at work, by its own name for the request. */
  const pendingSince = new Map<string, number>();

  /** Whether it is merged, and with that commit as its last one. */
  async function end({ repository, number, commit }: Omit<Input, 'decision'>) {
    const { status, body } = await gh.ask(calls.pullEnd(repository, number));
    const {
      merged,
      head,
      merge_commit_sha: made,
    } = (body ?? {}) as {
      readonly merged?: unknown;
      readonly head?: { readonly sha?: unknown } | null;
      readonly merge_commit_sha?: unknown;
    };
    if (status === 404) throw new GhFailure('not found');
    if (status !== 200 || typeof merged !== 'boolean') throw new GhFailure('unexpected');
    if (!merged) return { is: 'open' } as const;
    if (head?.sha !== commit) return { is: 'another' } as const;
    return { is: 'done', ...(text(made) ? { found: { commit: made } } : {}) } as const;
  }

  async function merge(input: Input, press: Press): Promise<Did> {
    const { repository, number, commit } = input;
    const key = thingKey(thingOf(input));
    const failed = (trouble: MergeTrouble): Did => {
      merging.troubles.set(key, { commit, trouble });
      return { outcome: 'failed', reason: trouble.why === 'other commit' ? 'moved' : 'refused' };
    };
    const refused = (result: Result) => failed(refusedWith(result));

    let call: calls.Call;
    try {
      const { press: now, profile } = await merging.now(repository, number);
      const why = whyNotMerge(now, press);
      if (why !== undefined) return failed({ why });
      const way = wayOf(profile);
      if (way === undefined) return failed({ why: 'to confirm' });
      call = calls.mergePull(repository, number, { commit, way, round: goesRound(now) });
    } catch (error) {
      return failed(
        error instanceof GhFailure
          ? { why: 'github', failure: failureOf(error) }
          : { why: 'unexpected' },
      );
    }

    let answer: Answer;
    try {
      answer = await gh.ask(call);
    } catch (error) {
      return error instanceof GhFailure && NOT_DONE.has(error.kind)
        ? failed({ why: 'github', failure: failureOf(error) })
        : 'unclear';
    }
    if (answer.status >= 500) return 'unclear';
    const first = resultOf(answer);
    const uuid = first.details?.uuid;
    // With 409 one is at work already: it is the one to wait for.
    if (text(uuid) && (answer.status === 202 || answer.status === 409)) {
      merging.requests.set(key, uuid);
      const last = await resultAt(repository, number, uuid);
      if (last?.status === 'failed') return refused(last);
    } else if (answer.status >= 400) return refused(first);

    // What it says that it did is looked at too.
    const now = await end(input).catch(() => undefined);
    return now?.is === 'done' ? did(thingOf(input), commit, now.found) : 'unclear';
  }

  /** The last that GitHub says of it: undefined when it does not say. */
  async function resultAt(repository: number, number: number, uuid: string) {
    const until = performance.now() + MOST_MS;
    try {
      for (;;) {
        const result = resultOf(await gh.ask(calls.mergeResult(repository, number, uuid)));
        if (result.status !== 'pending' || performance.now() > until) return result;
        await wait(everyMs);
      }
    } catch {
      return undefined;
    }
  }

  function did(on: Thing, commit: string, found: { readonly commit: string } | undefined) {
    merging.merged.set(thingKey(on), commit);
    merging.onMerged(on.repository);
    return { outcome: 'done', ...(found && { found }) } as const;
  }

  async function asked(on: Thing, commit: string): Promise<Asked> {
    const { repository } = on;
    const number = Number(on.id);
    const key = thingKey(on);
    const now = await end({ repository, number, commit });
    if (now.is === 'done') {
      const { found } = did(on, commit, now.found);
      return { happened: true, ...(found && { found }) };
    }
    const uuid = merging.requests.get(key);
    if (now.is === 'open' && uuid !== undefined) {
      const result = resultOf(await gh.ask(calls.mergeResult(repository, number, uuid)));
      if (result.status === 'pending') {
        const since = pendingSince.get(uuid) ?? performance.now();
        pendingSince.set(uuid, since);
        if (performance.now() - since < LONG_MS) merging.unanswered.delete(key);
        else merging.unanswered.set(key, { kind: 'no answer' });
        return 'running';
      }
      if (result.status === 'failed') {
        merging.troubles.set(key, { commit, trouble: refusedWith(result) });
      }
    }
    if (now.is === 'another') {
      merging.troubles.set(key, { commit, trouble: { why: 'merged already' } });
    }
    return { happened: false };
  }

  return {
    name: MERGE_PULL,
    after: MERGE_PULL,
    on: thingOf,
    inputOf: ({ decision, on, commit = '' }) => ({
      ...{ repository: on.repository, number: Number(on.id), commit, decision },
    }),

    // One press is one request, in the same life of the program: what was cut is asked for again by
    // the person, who sees it as it is then.
    stillMeant({ decision, on, commit = '' }) {
      if (merging.presses.has(decision)) return Promise.resolve(true);
      const key = thingKey(on);
      if (!merging.troubles.has(key)) {
        merging.troubles.set(key, { commit, trouble: { why: 'cut' } });
      }
      return Promise.resolve('never');
    },

    async do(input) {
      const press = merging.presses.get(input.decision);
      merging.presses.delete(input.decision);
      if (!press) return { outcome: 'failed', reason: 'refused' };
      return merge(input, press);
    },

    async ask({ on, for: decision }) {
      const commit = decision === undefined ? undefined : merging.commitOf(decision);
      if (commit === undefined) return 'cannot tell';
      const key = thingKey(on);
      try {
        const answer = await asked(on, commit);
        // One that is still at work says by itself whether it has been for too long.
        if (answer !== 'running') merging.unanswered.delete(key);
        return answer;
      } catch (error) {
        if (error instanceof GhFailure) merging.unanswered.set(key, failureOf(error));
        throw error;
      }
    },
  };
}

export interface Merges {
  readonly state: () => Pick<State, 'merges'>;
  readonly look: (what: {
    readonly repository: number;
    readonly number: number;
  }) => Promise<PullLook>;
  readonly merge: (
    what: { readonly repository: number; readonly number: number } & Press,
  ) => Promise<void>;
}

/** The only way to the act: the press of the person, one pull request at a time. */
export function createMerges(options: {
  readonly repositories: Pick<Repositories, 'state' | 'pullNow' | 'readSoon'>;
  readonly journal: Journal;
  readonly acts: Acts;
  readonly merging: Merging;
}): Merges {
  const { repositories, journal, acts, merging } = options;
  const decisions = () => journal.memory().decisions();
  const pressedAt = new Map<string, number>();
  merging.now = (repository, number) => repositories.pullNow(repository, number);
  merging.commitOf = (id) => decisions().find(({ decision }) => decision === id)?.commit;
  merging.onMerged = (repository) => {
    repositories.readSoon(repository);
  };

  const isListed = ({ repository }: Thing) =>
    repositories.state().repositories.some(({ id }) => id === repository);

  /** Decided and not begun, or begun and with no end known. */
  function underWay() {
    const open = new Set(
      journal
        .memory()
        .open()
        .flatMap(({ kind, for: decision }) => (kind === MERGE_PULL ? [decision] : [])),
    );
    return decisions().flatMap(({ decision, on, commit }) =>
      commit !== undefined && (open.has(decision) || merging.presses.has(decision)) && isListed(on)
        ? [{ on, commit, since: pressedAt.get(decision) }]
        : [],
    );
  }

  const mergedIn = (repository: number) =>
    repositories.state().repositories.find(({ id }) => id === repository)?.merged ?? [];

  /** Whether the list of those that are merged has it. */
  const isTold = ({ repository, number }: { repository: number; number: number }) =>
    mergedIn(repository).some((pull) => pull.number === number);

  function states(): readonly MergeState[] {
    const now = underWay().map(({ on, commit, since }): MergeState => {
      const unanswered = merging.unanswered.get(thingKey(on));
      return {
        ...{ repository: on.repository, number: Number(on.id), commit, is: 'merging' },
        ...(since !== undefined && { since }),
        ...(unanswered && { unanswered }),
      };
    });
    const busy = new Set(now.map((one) => thingKey(thingOf(one))));
    // Each is said until GitHub's list says that it is merged.
    const ended = decisions().flatMap(({ kind, on, commit: decided }): MergeState[] => {
      const key = thingKey(on);
      const what = { repository: on.repository, number: Number(on.id) };
      if (kind !== MERGE_PULL || busy.has(key) || isTold(what) || !isListed(on)) return [];
      if (decided === undefined) return [];
      const failed = merging.troubles.get(key);
      if (failed?.commit === decided) return [{ ...what, ...failed, is: 'not merged' }];
      const isDone = merging.merged.get(key) === decided;
      return isDone ? [{ ...what, commit: decided, is: 'merged' }] : [];
    });
    const last = new Map(ended.map((one) => [thingKey(thingOf(one)), one]));
    return [...now, ...last.values()];
  }

  return {
    state: () => ({ merges: states() }),

    async look({ repository, number }) {
      const { pull, press, profile, facts, required } = await repositories.pullNow(
        ...[repository, number],
      );
      const { headline, body, files, changedAt, closing, account, ...shown } = pull;
      const way = wayOf(profile);
      const round = goesRound(press);
      const whyNot = whyNotMerge(press, { commit: press.commit, round, account });
      return {
        ...{ pull: shown, toRead: { body, files, changedAt, closing }, required, round, account },
        ...(way ? { way } : {}),
        comesOut: comesOut(profile.choices.release, {
          releaseFiles: facts.releaseFiles,
          // With the other ways the commits of the branch tell it, and not the title.
          title: way === 'squash' ? headline : undefined,
          makes: makesOf(mergedIn(repository)),
        }),
        ...(whyNot ? { whyNot } : {}),
      };
    },

    merge({ repository, number, ...press }) {
      const on = thingOf({ repository, number });
      if (!isListed(on)) throw new Refusal('not listed');
      if (journal.state() !== 'usable') throw new Refusal('no journal');
      if (states().some((one) => holdsBack(one, repository))) throw new Refusal('merging');
      const decision = randomUUID();
      const key = thingKey(on);
      for (const before of [merging.troubles, merging.merged, merging.requests]) before.delete(key);
      merging.presses.set(decision, press);
      if (
        !acts.decide({ entry: 'decision', decision, kind: MERGE_PULL, on, commit: press.commit })
      ) {
        merging.presses.delete(decision);
        throw new Refusal('not saved');
      }
      pressedAt.set(decision, Date.now());
      return Promise.resolve();
    },
  };
}
