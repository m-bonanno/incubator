import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  isToConfirm,
  ownChecksOf,
  type Closed,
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

/** The repository's own checks: which ones there are, which ones run, and a run of them. */
export interface Trials {
  state(): Pick<State, 'trial'>;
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
  close(): void;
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
  commit?: string;
  is: Trial['is'];
  readonly steps: readonly Step[];
  trouble?: TrialTrouble;
  readonly stop: AbortController;
}

/** A container without a sign-in is enough: the checks have no use for one. */
const CAN_RUN: ReadonlySet<Closed> = new Set(['ready', 'signed out', 'signing in']);
const AGAIN_MS = 5_000;

export function createTrials(options: {
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf' | 'confirmChecks'>;
  readonly journal: Pick<Journal, 'state' | 'onUsable'>;
  readonly sessions: Pick<Sessions, 'environment'>;
  readonly box: TrialBox;
  /** An issue is being done: its checks and these would share the computer. */
  readonly isAtWork?: () => boolean;
  readonly againMs?: number;
}): Trials {
  const { gh, repositories, journal, sessions, box, isAtWork, againMs = AGAIN_MS } = options;
  let now: Running | undefined;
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

  async function untilDone(work: () => Promise<void>): Promise<void> {
    while (!isClosed()) {
      try {
        await work();
        return;
      } catch {
        await wait(againMs, undefined, { ref: false });
      }
    }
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
  journal.onUsable(() => void sweep());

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
    for (const step of steps) {
      const is = await perform(step, { signal }, work(running, step));
      // A red check says nothing of those after it. Without the packages none can run.
      if (is === 'stopped' || (step.what !== 'check' && is !== 'green')) break;
    }
    for (const step of steps) if (step.is === 'waiting') step.is = 'not run';
    if (!signal.aborted) running.is = 'over';
    await takeAway(id);
    running.is = 'over';
  }

  return {
    state() {
      if (!now) return {};
      const { repository, base, commit, is, steps, trouble } = now;
      return {
        trial: {
          ...{ repository, base, is },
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
        if (!CAN_RUN.has(sessions.environment())) throw new Refusal('no environment');
        now = {
          ...{ id: randomUUID(), repository: id, base: one.profile.choices.base },
          ...{ is: 'running', stop: new AbortController() },
          steps: [
            { what: 'copy', is: 'waiting' },
            { what: 'packages', is: 'waiting' },
            ...one.ownChecks.map((name): Step => ({ what: 'check', name, is: 'waiting' })),
          ],
        };
        void run(now);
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
      if (now?.repository !== id) return;
      now.stop.abort();
      now = undefined;
    },

    close() {
      closed = true;
      now?.stop.abort();
    },
  };
}
