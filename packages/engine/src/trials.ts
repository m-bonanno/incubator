import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  isToConfirm,
  ownChecksOf,
  type Closed,
  type CutTrial,
  type OwnChecks,
  type State,
  type Trial,
  type TrialStep,
  type TrialTrouble,
} from '@monster-oven/core';
import { copyBase, Trouble } from './base-copy.ts';
import * as calls from './calls.ts';
import type { Gh } from './gh.ts';
import { perform, shownStep, type Live } from './live-step.ts';
import { nodeOf } from './graphql.ts';
import type { Journal } from './journal.ts';
import { Refusal, type Repositories } from './repositories.ts';
import type { Sessions } from './sessions.ts';
import type { Held, TrialBox } from './trial-box.ts';
import { NO_TRIAL, type KeptTrial } from './trial-file.ts';
import type { WholeFile } from './whole-file.ts';

/** The repository's own checks: which ones there are, which ones run, and a run of them. */
export interface Trials {
  state(): Pick<State, 'trial' | 'cutTrial'>;
  /** What the repository has written, as GitHub has it now. */
  look(id: number): Promise<OwnChecks>;
  readonly confirm: (what: {
    readonly id: number;
    readonly names: readonly string[];
  }) => Promise<void>;
  /** It answers at once: how it goes is in `state`. */
  readonly begin: (what: { readonly id: number }) => Promise<void>;
  readonly stop: () => Promise<void>;
  /** The repository was taken off. */
  drop(id: number): void;
  /** Ends what runs, and answers once nothing of it is left, or when that takes too long. */
  close(): Promise<void>;
}

interface Manifest {
  readonly root: { readonly entries?: readonly { readonly name: string }[] } | null;
  readonly file: { readonly text?: string | null; readonly isTruncated?: boolean } | null;
}

type Step = Live<TrialStep>;
interface Running {
  readonly id: string;
  readonly repository: number;
  readonly base: string;
  readonly at: number;
  commit?: string;
  is: Trial['is'];
  readonly steps: readonly Step[];
  trouble?: TrialTrouble;
  readonly stop: AbortController;
}

/** A container without a sign-in is enough: the checks have no use for one. */
const CAN_RUN: ReadonlySet<Closed> = new Set(['ready', 'signed out', 'signing in']);
const AGAIN_MS = 5_000;
/** It takes half a second. The window ends the engine by force after five. */
const END_MS = 3_000;

export function createTrials(options: {
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf' | 'confirmChecks'>;
  readonly journal: Pick<Journal, 'state' | 'onUsable'>;
  readonly sessions: Pick<Sessions, 'environment'>;
  readonly box: TrialBox;
  /** An issue is being done: its checks and these would share the computer. */
  readonly isAtWork?: () => boolean;
  readonly file: WholeFile<KeptTrial>;
  readonly againMs?: number;
  readonly endMs?: number;
}): Trials {
  const { gh, repositories, journal, sessions, box, file, isAtWork } = options;
  const { againMs = AGAIN_MS, endMs = END_MS } = options;
  let now: Running | undefined;
  /** Of the last one, until nothing of it is left. */
  let ended: Promise<void> = Promise.resolve();
  let cut: CutTrial | undefined;
  let closed = false;
  /** What the page was shown of each repository. */
  const shown = new Map<number, readonly string[]>();
  /** The trials that are being taken away. */
  const going = new Map<string, Promise<void>>();
  // A function, so that each wait is followed by a fresh look.
  const isClosed = () => closed;

  const repositoryOf = (id: number) => {
    const one = repositories.state().repositories.find((other) => other.id === id);
    if (!one) throw new Refusal('not listed');
    return one;
  };

  /** Once at least: the end of the program waits for what it can still take away. */
  async function untilDone(work: () => Promise<void>): Promise<void> {
    for (;;) {
      try {
        await work();
        return;
      } catch {
        if (isClosed()) return;
        await wait(againMs, undefined, { ref: false });
      }
    }
  }

  /** A trial runs also when this cannot be written: only its cut would not be told. */
  const keep = (content: KeptTrial) =>
    file.write(content).catch(() => {
      console.error('That a trial runs could not be written');
    });
  async function tellCut(): Promise<void> {
    const read = await file.read();
    if (read.readable && !now) cut = read.content.running;
  }

  /** Until nothing of it is there. Who asks for one that is going waits for the same end. */
  function takeAway(trial: string): Promise<void> {
    const end =
      going.get(trial) ??
      untilDone(() => box.takeAway(trial)).finally(() => {
        going.delete(trial);
      });
    going.set(trial, end);
    return end;
  }

  /** What a program that was killed has left. A new trial does not wait for it. */
  const sweep = () =>
    untilDone(async () => {
      for (const trial of await box.left()) if (trial !== now?.id) void takeAway(trial);
    });
  // Not while another engine leads: what is there can be its own.
  journal.onUsable(() => {
    void tellCut();
    void sweep();
  });

  /** A step that could not be done is not one that went wrong. */
  function work(running: Running, step: Step): () => Promise<Held> {
    const { id, stop } = running;
    const { signal } = stop;
    const works: Readonly<Record<Step['what'], () => Promise<Held>>> = {
      copy: () => copy(running),
      packages: () => box.packages(id, signal),
      check: () => box.check(id, step.name ?? '', signal),
    };
    return async () => {
      try {
        return await works[step.what]();
      } catch (error) {
        const isKnown = error instanceof Trouble;
        if (!isKnown) console.error(`A step of a trial failed: ${step.what}`);
        if (!signal.aborted && step.what === 'copy') {
          running.trouble = isKnown ? error.trouble : { why: 'not copied' };
        }
        return { is: isKnown ? 'red' : 'unclear', printed: '' };
      }
    };
  }

  const copy = (running: Running): Promise<Held> =>
    copyBase({
      ...{ gh, box, id: running.id, repository: running.repository, base: running.base },
      signal: running.stop.signal,
      onCommit: (commit) => (running.commit = commit),
    });

  async function run(running: Running): Promise<void> {
    const { id, steps, stop } = running;
    const { signal } = stop;
    void sweep();
    // On the disk before anything of it begins: a program that is killed then can tell its cut.
    const written = keep({
      ...NO_TRIAL,
      running: { repository: running.repository, at: running.at },
    });
    for (const step of steps) {
      const is = await perform(step, { signal }, () => written.then(work(running, step)));
      // A red check says nothing of those after it. Without the packages none can run.
      if (is === 'stopped' || (step.what !== 'check' && is !== 'green')) break;
    }
    for (const step of steps) if (step.is === 'waiting') step.is = 'not run';
    const over = async () => {
      // One that was dropped can end after another began.
      if (!isClosed() && (!now || now === running)) await keep(NO_TRIAL);
      running.is = 'over';
    };
    if (!signal.aborted) await over();
    await takeAway(id);
    if (running.is !== 'over') await over();
  }

  return {
    state() {
      if (!now) return cut ? { cutTrial: cut } : {};
      const { repository, base, at, commit, is, steps, trouble } = now;
      return {
        trial: {
          ...{ repository, base, at, is },
          ...(commit === undefined ? {} : { commit }),
          steps: steps.map(shownStep),
          ...(trouble ? { trouble } : {}),
        },
      };
    },

    async look(id) {
      const { nodeId } = repositories.idsOf(id);
      const { base } = repositoryOf(id).profile.choices;
      const { root, file } = nodeOf(await gh.ask(calls.manifest(nodeId, base))) as Manifest;
      const text = file?.isTruncated === false ? file.text : undefined;
      const found = ownChecksOf(
        root?.entries?.map(({ name }) => name),
        text ?? undefined,
      );
      shown.set(id, found.is === 'there' ? found.scripts.map(({ name }) => name) : []);
      return found;
    },

    async confirm({ id, names }) {
      const offered = shown.get(id) ?? [];
      if (names.length === 0 || names.some((name) => !offered.includes(name))) {
        throw new Refusal('other checks');
      }
      await repositories.confirmChecks(
        id,
        offered.filter((name) => names.includes(name)),
      );
    },

    begin({ id }) {
      // Async, so that a refusal is an answer like the others.
      return Promise.resolve().then(() => {
        if (now && now.is !== 'over') throw new Refusal('already trying');
        if (isAtWork?.()) throw new Refusal('at work');
        const one = repositoryOf(id);
        if (isToConfirm(one)) throw new Refusal('to confirm');
        if (!one.ownChecks?.length) throw new Refusal('no checks');
        if (journal.state() !== 'usable') throw new Refusal('no journal');
        if (isClosed() || !CAN_RUN.has(sessions.environment())) throw new Refusal('no environment');
        cut = undefined;
        now = {
          ...{ id: randomUUID(), repository: id, base: one.profile.choices.base, at: Date.now() },
          ...{ is: 'running', stop: new AbortController() },
          steps: [
            { what: 'copy', is: 'waiting' },
            { what: 'packages', is: 'waiting' },
            ...one.ownChecks.map((name): Step => ({ what: 'check', name, is: 'waiting' })),
          ],
        };
        ended = Promise.all([ended, run(now)]).then(() => undefined);
      });
    },

    stop() {
      if (now?.is === 'running') {
        now.is = 'stopping';
        now.stop.abort();
      }
      return Promise.resolve();
    },

    drop(id) {
      shown.delete(id);
      if (cut?.repository === id) {
        cut = undefined;
        void keep(NO_TRIAL);
      }
      if (now?.repository !== id) return;
      now.stop.abort();
      now = undefined;
    },

    async close() {
      closed = true;
      now?.stop.abort();
      await Promise.race([ended, wait(endMs, undefined, { ref: false })]);
    },
  };
}
