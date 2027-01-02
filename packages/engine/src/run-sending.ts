import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  branchOf,
  canGoOn,
  isListed,
  SEND_STEPS,
  UPDATE_STEPS,
  type Made,
  type PrivateIn,
  type RepositoryState,
  type RunNow,
  type RunState,
  type RunStep,
  type RunTrouble,
  type SendStep,
} from '@monster-oven/core';
import type { Acts } from './acts.ts';
import { baseSince } from './base-since.ts';
import { GhFailure, type Gh } from './gh.ts';
import { failureOf } from './issues.ts';
import type { Journal } from './journal.ts';
import type { Live } from './live-step.ts';
import type { Next } from './next.ts';
import { Refusal, type Repositories } from './repositories.ts';
import type { KeptRun, Press } from './run-file.ts';
import {
  ACTS,
  beginAgain,
  fingerprint,
  lookFor,
  madeIn,
  SEND_CHANGE,
  UPDATE_PULL,
  weigh,
  type NamedFile,
  type Ready,
  type Sendings,
} from './sending.ts';
import type { IssueBox } from './trial-box.ts';
import { without } from './without.ts';

/** What a change that is ready is for GitHub, as it is kept. */
export interface KeptOut {
  /** The same for every try, but after one that GitHub refused: what has it is found again. */
  readonly branch: string;
  readonly files: readonly NamedFile[];
  readonly found: readonly PrivateIn[];
  /** The decision of the person, in the journal, until it is known what came of it. */
  readonly yes?: string;
  /** That the person saw when they said yes. */
  readonly account?: string;
  /** What is on GitHub of it, when it did not go out whole. */
  readonly made?: Made;
  /** The pull request, and when it was known to be there, in milliseconds. */
  readonly opened?: { readonly number: number; readonly at: number };
}

export interface RunSending {
  /** A press of the person. It answers once all that would be public was looked at. */
  readonly send: (what: {
    readonly run: string;
    readonly notPrivate: boolean;
    /** That the page showed: it goes out with no other. */
    readonly account: string;
    /** How many times the base has moved since the press. */
    readonly times?: number;
  }) => Promise<void>;
  /** From now on nothing more of it is asked of GitHub, whatever is still to be written of that. */
  readonly halt: (run: string) => void;
  /** It is at work again. */
  readonly letGo: (run: string) => void;
  /** What is happening with it. Undefined when nothing is. */
  readonly nowOf: (run: KeptRun) => RunNow | undefined;
  /** What is on GitHub of one that was stopped. `reading`: nothing more leaves, and no one left. */
  readonly leftOf: (run: KeptRun) => 'asked' | 'reading' | Made | undefined;
  /** The person has pressed, and what goes out is being looked at. */
  readonly isWeighed: (run: string) => boolean;
  readonly outOf: (run: KeptRun) => Pick<RunState, 'out'>;
  /** Takes up what was going out when the program ended. */
  readonly resume: () => void;
  readonly close: () => void;
}

const LOOK_EVERY_MS = 100;
/** GitHub that does not answer is asked less and less often. */
const MOST_BETWEEN_MS = 30_000;
/** A list of GitHub's that was being read while the pull request was opened can lack it. */
const READ_MS = 120_000;

/** With a base that moves each time, the person decides whether to go on. */
const MOST_TIMES = 2;

/** What is done on GitHub with one: a pull request that is open gets only a commit more. */
const outOfRun = ({ onto }: KeptRun): readonly SendStep[] => (onto ? UPDATE_STEPS : SEND_STEPS);
/** Of those steps, and not of the work before. */
export const isOnGitHub = ({ what }: RunStep): boolean =>
  [...SEND_STEPS, ...UPDATE_STEPS].some((one) => one === what);

/** One for each thing that was found, with its place. */
const namesOf = (all: readonly PrivateIn[]) =>
  all.flatMap(({ where, path, found }) =>
    found.map(({ kind, text }) => JSON.stringify([where, path, kind, text])),
  );

export function createRunSending(options: {
  readonly gh: Pick<Gh, 'ask'>;
  readonly box: Pick<IssueBox, 'outgoing'>;
  readonly journal: Pick<Journal, 'state' | 'memory'>;
  readonly acts: Pick<Acts, 'decide'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf' | 'readSoon'>;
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
    readonly change: (
      run: KeptRun,
      patch: Pick<KeptRun, 'out'> & Untroubled & { readonly steps?: readonly Live<RunStep>[] },
    ) => Promise<void>;
    /** Puts it on its base as it is now. Then it goes out by itself, if it is as it was read. */
    readonly bring: (run: KeptRun, press: Press) => Promise<void>;
    /** The same, from what is in its branch now. */
    readonly restart: (run: KeptRun, press: Press) => Promise<void>;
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
  /** The press of each. One that is not here any more sends nothing. */
  const weighing = new Map<string, symbol>();
  const following = new Set<string>();
  /** Those that the person has stopped. */
  const halted = new Set<string>();
  let closed = false;
  // A function, so that each wait is followed by a fresh look.
  const isClosed = () => closed;

  const runOf = (id: string) => runs.all().find((run) => run.id === id);
  const repositoryOf = (id: number): RepositoryState | undefined =>
    repositories.state().repositories.find((one) => one.id === id);

  function readyOf(run: KeptRun): Ready | undefined {
    const { id, number, name, base, commit, tree, copied, files, pull, onto } = run;
    if (run.at !== 'ready' || commit === undefined || tree === undefined || !pull) return undefined;
    return {
      id,
      number,
      name: repositoryOf(run.repository)?.name ?? name,
      base,
      commit,
      tree,
      copied,
      files,
      ...pull,
      head: onto?.head,
    };
  }
  /** As they were when the work began: its title was written for them. */
  const namesOfRun = ({ names, repository }: KeptRun) =>
    names ?? repositoryOf(repository)?.profile.choices.names;
  function branchNameOf(run: KeptRun, { number, title }: Ready): string {
    if (run.onto) return run.onto.branch;
    if (run.out) return run.out.branch;
    return branchOf({ names: namesOfRun(run) ?? 'free', title, number, run: run.id });
  }
  /**
   * For one that GitHub refused. Git takes no `docs/…` where there is a branch `docs`, and a rule of
   * the repository can want the folder: so the next try has the other of the two.
   */
  function otherNameOf(run: KeptRun, ready: Ready): string {
    const usual = branchNameOf(without(run, 'out'), ready);
    return run.out?.branch === usual ? usual.replace('/', '-') : usual;
  }

  sendings.of = (id) => {
    const run = runOf(id);
    const ready = run && readyOf(run);
    if (!run?.out || !ready) return undefined;
    const isMeant =
      run.out.yes !== undefined && !run.trouble && !run.stopped && !halted.has(run.id);
    // The file of the repositories that cannot be read does not say that it was taken off.
    const isUnknown = repositories.state().unreadable !== undefined;
    const { branch, files, found, account = '' } = run.out;
    return {
      ...{ ...ready, branch, files, found, account },
      issue: { title: run.title, body: run.body },
      repository:
        isUnknown || !repositoryOf(run.repository)
          ? { id: run.repository, nodeId: '' }
          : repositories.idsOf(run.repository),
      isWanted: isMeant && (isUnknown ? 'unreachable' : runs.missing(run) === undefined),
    };
  };

  /** Each of the three as the journal says it, and GitHub before it. */
  function showSteps(run: KeptRun, decision: string): void {
    const done = journal.memory().actsFor(decision);
    for (const what of outOfRun(run)) {
      const step = runs.stepsOf(run.id).find((one) => one.what === what);
      const act = done.findLast(({ kind }) => kind === ACTS[what]);
      if (!step) continue;
      if (act?.outcome === 'done') step.is = 'green';
      else if (act?.outcome === 'failed') step.is = 'red';
      else step.is = act ? 'running' : 'waiting';
    }
  }

  const isOpened = (out: KeptOut, number: number): KeptOut => ({
    ...without(out, 'made'),
    opened: { number, at: Date.now() },
  });
  /** With what the last look at GitHub found. Without one, what was known before. */
  function withMade(id: string, out: KeptOut, before: Made | undefined): KeptOut {
    const made = sendings.seen.has(id) ? sendings.seen.get(id) : before;
    return { ...without(out, 'made'), ...(made && { made }) };
  }

  /** One that was stopped, with no act of it that is open. False while GitHub has to be asked. */
  async function ended(id: string, out: KeptOut, before: Made | undefined): Promise<boolean> {
    const what = sendings.of(id);
    // Its journal can have been lost, with what had left.
    if (sendings.left.has(id) && what) {
      try {
        const seen = await lookFor(gh, what);
        sendings.left.delete(id);
        sendings.seen.set(id, madeIn(seen));
        if (seen.pull !== undefined) {
          await runs.note(id, { out: isOpened(out, seen.pull) });
          return true;
        }
      } catch (error) {
        if (error instanceof GhFailure) sendings.unanswered.set(id, failureOf(error));
        return false;
      }
    }
    // The stop is written first. One that the disk has refused is a pause.
    await runs.inTurn(() => Promise.resolve());
    const isStopped = runOf(id)?.stopped !== undefined;
    await runs.note(id, {
      out: withMade(id, out, before),
      ...(isStopped ? {} : { trouble: { why: 'paused' } }),
    });
    return true;
  }

  /** From the yes to the pull request, or to why there is none. */
  async function sent(id: string): Promise<void> {
    let pause = LOOK_EVERY_MS;
    while (!isClosed()) {
      const run = runOf(id);
      const ready = run && readyOf(run);
      if (!run?.out || !ready || run.out.yes === undefined || run.trouble) return;
      const { yes, account = '' } = run.out;
      const out = without(run.out, 'yes');
      const isHalted = run.stopped !== undefined || halted.has(id);
      if (journal.state() === 'usable') {
        const memory = journal.memory();
        // Not there yet, or its journal was set aside: the yes is still the person's.
        if (!isHalted && !memory.hasDecision(yes)) {
          const on = { repository: run.repository, what: 'task', id } as const;
          const text = fingerprint({ ...ready, branch: out.branch, account });
          const kind = run.onto ? UPDATE_PULL : SEND_CHANGE;
          const decision = { decision: yes, kind, on, text };
          if (!acts.decide({ entry: 'decision', ...decision })) {
            await runs.note(id, { out, trouble: { why: 'not written' } });
            return;
          }
        }
        showSteps(run, yes);
        const all = memory.actsFor(yes);
        const done = (what: SendStep) =>
          all.find(({ kind, outcome }) => kind === ACTS[what] && outcome === 'done');
        const last = done(run.onto ? 'update' : 'pull');
        if (last) {
          const number = run.onto ? run.number : Number(last.found?.pull);
          await runs.note(id, { out: isOpened(out, number) });
          repositories.readSoon(run.repository);
          return;
        }
        const first = out.made ?? (done('branch') ? 'branch' : undefined);
        const before = done('commit') ? 'commit' : first;
        // What had left already comes to its end before anything else can be done with it.
        const isOpen = all.some(({ outcome }) => outcome === 'open');
        if (isHalted && !isOpen) {
          if (await ended(id, out, before)) return;
          pause = Math.min(pause * 2, MOST_BETWEEN_MS);
        }
        const isOver =
          all.some(({ outcome }) => outcome === 'failed') ||
          outOfRun(run).some((what) => memory.isVoid(yes, ACTS[what]));
        if (isOver && !isHalted && !isOpen) {
          const trouble = runs.missing(run) ?? sendings.troubles.get(id) ?? { why: 'unexpected' };
          const isRefused = trouble.why === 'not taken' && trouble.of === 'branch';
          const branch = isRefused ? otherNameOf(run, ready) : out.branch;
          await runs.note(id, { out: { ...withMade(id, out, before), branch }, trouble });
          return;
        }
      }
      await wait(pause, undefined, { ref: false });
    }
  }

  /** One that was open already is in the list of before too, in conflict. */
  const isNew = ({ onto, number }: KeptRun, { open }: RepositoryState, at: number) =>
    !onto ||
    ((open?.readAt ?? 0) > at &&
      open?.pulls.list.find((one) => one.number === number)?.commit !== onto.head);

  /** Until GitHub gives it, open or merged: from then on that is its card. */
  async function shown(id: string): Promise<void> {
    while (!isClosed()) {
      const run = runOf(id);
      if (!run?.out?.opened) return;
      const { number, at } = run.out.opened;
      const listed = repositoryOf(run.repository);
      const readAt = listed?.open?.readAt ?? 0;
      const isThere = listed !== undefined && isListed(listed, number) && isNew(run, listed, at);
      // One that was closed at once is never in a list.
      if (isThere || readAt > at + READ_MS || !listed) {
        try {
          if (!run.onto) await next.toTriage(run);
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
    // They would send the work without what they have just written.
    if (run.unsent !== undefined) throw new Refusal('moved on');
    const why = runs.missing(run)?.why;
    if (why) throw new Refusal(why === 'not listed' || why === 'to confirm' ? why : 'moved on');
    if (!namesOfRun(run)) throw new Refusal('no names');
    if (journal.state() !== 'usable') throw new Refusal('no journal');
    return { run, ready };
  }

  /**
   * One of which a part is on GitHub stays on the commit that it has there. One of an older version
   * stays on its own too: what it began from has no name.
   */
  async function sinceBegun({ out, repository, base, commit, copied }: KeptRun) {
    if (out?.made || commit === undefined || copied === undefined) return 'same';
    try {
      return await baseSince(gh, { repository, base, commit });
    } catch (error) {
      if (!(error instanceof GhFailure)) throw error;
      return { why: 'github', failure: failureOf(error) } as const;
    }
  }

  return {
    async send({ run: id, notPrivate, account, times = 0 }) {
      const isOut = ({ out }: KeptRun) => out?.yes !== undefined || out?.opened !== undefined;
      const first = toSend(id);
      // The same press, twice.
      if (weighing.has(id) || isOut(first.run)) return;
      if (first.run.trouble?.why === 'branch moved') {
        await runs.inTurn(() =>
          runs.restart(toSend(id).run, { account, notPrivate: false, times: 1 }),
        );
        return;
      }
      const press = Symbol();
      weighing.set(id, press);
      halted.delete(id);
      try {
        const { ready } = first;
        const branch = branchNameOf(first.run, ready);
        const { id: repository } = repositories.idsOf(first.run.repository);
        const looked = async () => {
          const since = await sinceBegun(first.run);
          if (since === 'moved') return since;
          if (since !== 'same') return { trouble: since };
          return weigh({ gh, box, own }, ready, { repository, branch });
        };
        const weighed = await looked().catch((error: unknown) => {
          // Its name alone: the words of an error can hold what a repository said.
          console.error(`A change was not sent: ${error instanceof Error ? error.name : ''}`);
          return { trouble: { why: 'unexpected' } } as const;
        });
        await runs.inTurn(async () => {
          // It can have been stopped while it was looked at, and be at work again since then.
          if (weighing.get(id) !== press) throw new Refusal('moved on');
          const { run } = toSend(id);
          if (weighed === 'moved') {
            if (times >= MOST_TIMES) await runs.change(run, { trouble: { why: 'base moves' } });
            else await runs.bring(run, { account, notPrivate, times: times + 1 });
            return;
          }
          if ('trouble' in weighed) {
            await runs.change(run, { trouble: weighed.trouble });
            return;
          }
          const wasShown = new Set(namesOf(run.out?.found ?? []));
          const isAnswered = notPrivate && namesOf(weighed.found).every((one) => wasShown.has(one));
          const isToAsk = weighed.found.length > 0 && !isAnswered;
          const { made } = run.out ?? {};
          const out = { ...weighed, ...(made && { made }) };
          if (isToAsk) {
            await runs.change(run, { out, trouble: undefined });
            throw new Refusal('private');
          }
          const steps = runs.stepsOf(id);
          const before = steps.filter((step) => !isOnGitHub(step));
          const after = outOfRun(run).map((what) => ({ what, is: 'waiting' }) as const);
          const all = [...before, ...after];
          beginAgain(sendings, id);
          await runs.change(run, {
            ...{ out: { ...out, account, yes: randomUUID() }, trouble: undefined, steps: all },
          });
          steps.splice(0, steps.length, ...all);
        });
      } finally {
        if (weighing.get(id) === press) weighing.delete(id);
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
      if (halted.has(id)) return { is: 'stopping' };
      const failure = sendings.unanswered.get(id);
      return { is: 'sending', ...(failure && { waits: failure }) };
    },

    outOf(run) {
      const ready = readyOf(run);
      if (!ready) return {};
      const { found = [], yes, account: seen } = run.out ?? {};
      const { trouble, repository } = run;
      // That one was read after the others.
      const isOther = trouble?.why === 'other account';
      const now = isOther ? trouble.account : repositoryOf(repository)?.open?.account;
      const account = yes === undefined ? now : seen;
      const branch = branchNameOf(run, ready);
      return { out: { branch, found, ...(account !== undefined && { account }) } };
    },

    isWeighed: (run) => weighing.has(run),

    halt(run) {
      halted.add(run);
      weighing.delete(run);
    },
    letGo: (run) => halted.delete(run),
    leftOf({ id, out }) {
      if (out?.yes === undefined) return out?.made;
      return sendings.left.has(id) ? 'asked' : 'reading';
    },

    resume() {
      for (const { id, out } of runs.all()) {
        if (out?.yes !== undefined) sendings.left.add(id);
        if (out?.yes !== undefined || out?.opened) follow(id);
      }
    },

    close() {
      closed = true;
      sendings.isClosing = true;
    },
  };
}

interface Untroubled {
  readonly trouble?: RunTrouble | undefined;
}
