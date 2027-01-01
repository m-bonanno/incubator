import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  branchOf,
  canGoOn,
  SEND_STEPS,
  type PrivateIn,
  type RepositoryState,
  type RunNow,
  type RunState,
  type RunStep,
  type RunTrouble,
} from '@monster-oven/core';
import type { Acts } from './acts.ts';
import type { Gh } from './gh.ts';
import type { Journal } from './journal.ts';
import type { Live } from './live-step.ts';
import type { Next } from './next.ts';
import { Refusal, type Repositories } from './repositories.ts';
import type { KeptRun } from './run-file.ts';
import {
  ACTS,
  fingerprint,
  SEND_CHANGE,
  weigh,
  type NamedFile,
  type Ready,
  type Sendings,
} from './sending.ts';
import type { IssueBox } from './trial-box.ts';
import { without } from './without.ts';

/** What a change that is ready is for GitHub, as it is kept. */
export interface KeptOut {
  /** The same for every try: what was sent with it is found again. */
  readonly branch: string;
  readonly files: readonly NamedFile[];
  readonly found: readonly PrivateIn[];
  /** The decision of the person, in the journal, while it is being sent. */
  readonly yes?: string;
  /** The pull request, and when it was known to be there, in milliseconds. */
  readonly opened?: { readonly number: number; readonly at: number };
}

export interface RunSending {
  /** A press of the person. It answers once all that would be public was looked at. */
  readonly send: (what: { readonly run: string; readonly notPrivate: boolean }) => Promise<void>;
  /** What is happening with it. Undefined when nothing is. */
  readonly nowOf: (run: KeptRun) => RunNow | undefined;
  readonly outOf: (run: KeptRun) => Pick<RunState, 'out'>;
  /** Takes up what was going out when the program ended. */
  readonly resume: () => void;
  readonly close: () => void;
}

const LOOK_EVERY_MS = 100;
/** A list of GitHub's that was being read while the pull request was opened can lack it. */
const READ_MS = 120_000;

/** One for each thing that was found, with its place. */
const namesOf = (all: readonly PrivateIn[]) =>
  all.flatMap(({ where, path, found }) =>
    found.map(({ kind, text }) => JSON.stringify([where, path, kind, text])),
  );

/** What a run keeps of its going out when the person stops it: it can be taken up again. */
export const notSent = ({ out }: KeptRun) => (out ? { out: without(out, 'yes') } : {});

export function createRunSending(options: {
  readonly gh: Pick<Gh, 'ask'>;
  readonly box: Pick<IssueBox, 'outgoing'>;
  readonly journal: Pick<Journal, 'state' | 'memory'>;
  readonly acts: Pick<Acts, 'decide'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf'>;
  readonly next: Pick<Next, 'toTriage'>;
  readonly sendings: Sendings;
  /** The names of the computer and of its person. */
  readonly own: readonly string[];
  readonly runs: {
    readonly all: () => readonly KeptRun[];
    readonly stepsOf: (id: string) => Live<RunStep>[];
    /** What it rests on that is not as it was. */
    readonly missing: (run: KeptRun) => RunTrouble | undefined;
    readonly inTurn: <T>(act: () => Promise<T>) => Promise<T>;
    /** It fails when it cannot be written. */
    readonly change: (run: KeptRun, patch: Pick<KeptRun, 'out'> & Untroubled) => Promise<void>;
    /** It holds also when the disk refuses it. */
    readonly note: (
      id: string,
      patch: { readonly out?: KeptOut; readonly trouble?: RunTrouble },
    ) => Promise<void>;
    /** Nothing of it is needed on this computer any more. */
    readonly forget: (id: string) => Promise<void>;
  };
}): RunSending {
  const { gh, box, journal, acts, repositories, next, sendings, own, runs } = options;
  const weighing = new Set<string>();
  const following = new Set<string>();
  let closed = false;
  // A function, so that each wait is followed by a fresh look.
  const isClosed = () => closed;

  const runOf = (id: string) => runs.all().find((run) => run.id === id);
  const repositoryOf = (id: number): RepositoryState | undefined =>
    repositories.state().repositories.find((one) => one.id === id);

  function readyOf(run: KeptRun): Ready | undefined {
    const { id, number, name, base, commit, tree, files, pull } = run;
    if (run.at !== 'ready' || commit === undefined || tree === undefined || !pull) return undefined;
    return {
      id,
      number,
      name: repositoryOf(run.repository)?.name ?? name,
      base,
      commit,
      tree,
      files,
      ...pull,
    };
  }
  /** As they were when the work began: its title was written for them. */
  const namesOfRun = ({ names, repository }: KeptRun) =>
    names ?? repositoryOf(repository)?.profile.choices.names;
  function branchNameOf(run: KeptRun, { number, title }: Ready): string {
    if (run.out) return run.out.branch;
    return branchOf({ names: namesOfRun(run) ?? 'free', title, number, run: run.id });
  }

  sendings.of = (id) => {
    const run = runOf(id);
    const ready = run && readyOf(run);
    if (!run?.out || !ready) return undefined;
    const isMeant = run.out.yes !== undefined && !run.trouble && !run.stopped;
    // The file of the repositories that cannot be read does not say that it was taken off.
    const isUnknown = repositories.state().unreadable !== undefined;
    const { branch, files, found } = run.out;
    return {
      ...{ ...ready, branch, files, found },
      issue: { title: run.title, body: run.body },
      repository:
        isUnknown || !repositoryOf(run.repository)
          ? { id: run.repository, nodeId: '' }
          : repositories.idsOf(run.repository),
      isWanted: isMeant && (isUnknown ? 'unreachable' : runs.missing(run) === undefined),
    };
  };

  /** Each of the three as the journal says it, and GitHub before it. */
  function showSteps(id: string, decision: string): void {
    const done = journal.memory().actsFor(decision);
    for (const what of SEND_STEPS) {
      const step = runs.stepsOf(id).find((one) => one.what === what);
      const act = done.findLast(({ kind }) => kind === ACTS[what]);
      if (!step) continue;
      if (act?.outcome === 'done') step.is = 'green';
      else if (act?.outcome === 'failed') step.is = 'red';
      else step.is = act ? 'running' : 'waiting';
    }
  }

  /** From the yes to the pull request, or to why there is none. */
  async function sent(id: string): Promise<void> {
    while (!isClosed()) {
      const run = runOf(id);
      const ready = run && readyOf(run);
      if (!run?.out || !ready || run.out.yes === undefined || run.stopped || run.trouble) return;
      const { out } = run;
      const { yes } = run.out;
      const stop = (trouble: RunTrouble) => runs.note(id, { out: without(out, 'yes'), trouble });
      if (journal.state() === 'usable') {
        const memory = journal.memory();
        // Not there yet, or its journal was set aside: the yes is still the person's.
        if (!memory.hasDecision(yes)) {
          const on = { repository: run.repository, what: 'task', id } as const;
          const text = fingerprint({ ...ready, branch: out.branch });
          const decision = { decision: yes, kind: SEND_CHANGE, on, text };
          if (!acts.decide({ entry: 'decision', ...decision })) {
            await stop({ why: 'not written' });
            return;
          }
        }
        showSteps(id, yes);
        const all = memory.actsFor(yes);
        const pull = all.find(({ kind, outcome }) => kind === ACTS.pull && outcome === 'done');
        if (pull) {
          const opened = { number: Number(pull.found?.pull), at: Date.now() };
          await runs.note(id, { out: { ...without(out, 'yes'), opened } });
          return;
        }
        const isOver =
          all.some(({ outcome }) => outcome === 'failed') ||
          SEND_STEPS.some((what) => memory.isVoid(yes, ACTS[what]));
        if (isOver) {
          await stop(runs.missing(run) ?? sendings.troubles.get(id) ?? { why: 'unexpected' });
          return;
        }
      }
      await wait(LOOK_EVERY_MS, undefined, { ref: false });
    }
  }

  /** Until it is among the pull requests that GitHub gives: from then on that is its card. */
  async function shown(id: string): Promise<void> {
    while (!isClosed()) {
      const run = runOf(id);
      if (!run?.out?.opened) return;
      const { number, at } = run.out.opened;
      const listed = repositoryOf(run.repository);
      const { readAt = 0, pulls } = listed?.open ?? {};
      const isThere = pulls?.list.some((one) => one.number === number) ?? false;
      // One that was merged or closed at once is never in the list.
      if (isThere || readAt > at + READ_MS || !listed) {
        try {
          await next.toTriage(run);
          await runs.forget(id);
          return;
        } catch {
          // The disk, or the journal, can take it later.
        }
      }
      await wait(LOOK_EVERY_MS * 10, undefined, { ref: false });
    }
  }

  function follow(id: string): void {
    if (following.has(id)) return;
    following.add(id);
    void sent(id)
      .then(() => shown(id))
      .catch(() => {
        console.error('A change that goes out is not followed any more');
      })
      .finally(() => following.delete(id));
  }

  /** What can be sent now, or a refusal. */
  function toSend(id: string): { readonly run: KeptRun; readonly ready: Ready } {
    const run = runOf(id);
    const ready = run && readyOf(run);
    if (!ready || run.stopped || (run.trouble && !canGoOn(run.trouble))) {
      throw new Refusal('moved on');
    }
    const why = runs.missing(run)?.why;
    if (why) throw new Refusal(why === 'not listed' || why === 'to confirm' ? why : 'moved on');
    if (!namesOfRun(run)) throw new Refusal('no names');
    if (journal.state() !== 'usable') throw new Refusal('no journal');
    return { run, ready };
  }

  return {
    async send({ run: id, notPrivate }) {
      const isOut = ({ out }: KeptRun) => out?.yes !== undefined || out?.opened !== undefined;
      const first = toSend(id);
      // The same press, twice.
      if (weighing.has(id) || isOut(first.run)) return;
      weighing.add(id);
      try {
        const { ready } = first;
        const branch = branchNameOf(first.run, ready);
        const { id: repository } = repositories.idsOf(first.run.repository);
        const weighed = await weigh({ gh, box, own }, ready, { repository, branch }).catch(
          (error: unknown) => {
            // Its name alone: the words of an error can hold what a repository said.
            console.error(`A change was not sent: ${error instanceof Error ? error.name : ''}`);
            return { trouble: { why: 'unexpected' } } as const;
          },
        );
        await runs.inTurn(async () => {
          // It can have been stopped while it was looked at.
          const { run } = toSend(id);
          if ('trouble' in weighed) {
            await runs.change(run, { trouble: weighed.trouble });
            return;
          }
          const wasShown = new Set(namesOf(run.out?.found ?? []));
          const isAnswered = notPrivate && namesOf(weighed.found).every((one) => wasShown.has(one));
          const isToAsk = weighed.found.length > 0 && !isAnswered;
          if (!isToAsk) {
            const steps = runs.stepsOf(id);
            const before = steps.filter(({ what }) => !SEND_STEPS.some((one) => one === what));
            const those = SEND_STEPS.map((what) => ({ what, is: 'waiting' }) as const);
            steps.splice(0, steps.length, ...before, ...those);
            sendings.troubles.delete(id);
          }
          await runs.change(run, {
            out: { ...weighed, ...(isToAsk ? {} : { yes: randomUUID() }) },
            trouble: undefined,
          });
          if (isToAsk) throw new Refusal('private');
        });
      } finally {
        weighing.delete(id);
      }
      follow(id);
    },

    nowOf({ id, out, name, repository }) {
      if (out?.opened) {
        const { number } = out.opened;
        const now = repositoryOf(repository)?.name ?? name;
        return { is: 'opened', number, url: `https://github.com/${now}/pull/${String(number)}` };
      }
      if (out?.yes === undefined && !weighing.has(id)) return undefined;
      const failure = sendings.unanswered.get(id);
      return { is: 'sending', ...(failure && { waits: failure }) };
    },

    outOf(run) {
      const ready = readyOf(run);
      if (!ready) return {};
      const { found = [] } = run.out ?? {};
      return { out: { branch: branchNameOf(run, ready), found } };
    },

    resume() {
      for (const { id, out } of runs.all()) if (out?.yes !== undefined || out?.opened) follow(id);
    },

    close() {
      closed = true;
    },
  };
}

interface Untroubled {
  readonly trouble?: RunTrouble | undefined;
}
