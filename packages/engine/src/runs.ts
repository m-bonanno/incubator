import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  canGoOn,
  isHidden,
  isProtected,
  isSameIssue,
  isTestCheck,
  isTestFile,
  isNamed,
  isTooLarge,
  isToConfirm,
  takesHint,
  whyNotStart,
  type Answered,
  type Asked,
  type Back,
  type ChangedFile,
  type GaveUp,
  type Review,
  type IssueRef,
  type Missed,
  type RepositoryState,
  type Requested,
  type RunNow,
  type RunState,
  type RunStep,
  type RunTrouble,
  type Size,
  type StartFrom,
  type State,
  type Trial,
  type Updated,
  type WhatItRestsOn,
  type WhyNotGoOn,
  type Written,
} from '@monster-oven/core';
import type { Brought, Given } from '../container/copies.ts';
import type { Acts } from './acts.ts';
import { copyBase, ofGitHub, Trouble } from './base-copy.ts';
import { baseSince } from './base-since.ts';
import { copyBranch, type Branched } from './branch-copy.ts';
import type { Gh } from './gh.ts';
import type { Journal } from './journal.ts';
import { perform, shownStep, type Live } from './live-step.ts';
import type { Next } from './next.ts';
import {
  answerAsked,
  answerWords,
  commandOf,
  correctWords,
  GO_ON,
  hintWords,
  interruptedWords,
  missedAsked,
  missedReview,
  missedSolving,
  missedWords,
  planName,
  planOf,
  printedWords,
  TOO_LARGE,
  RUN_MODEL,
  RUN_SKILL,
  undoneReview,
  undoWords,
  whyWords,
} from './plan.ts';
import {
  pullOf,
  REVIEW_JOB,
  reviewCommand,
  reviewFile,
  testsFile,
  TEXT_JOB,
  textCommand,
  ticketOf,
} from './review-words.ts';
import { Refusal, type Repositories } from './repositories.ts';
import { readPull } from './read-open.ts';
import { createRunSending, isOnGitHub, type RunSending } from './run-sending.ts';
import {
  NO_RUNS,
  OF_WORK,
  type KeptRequest,
  type KeptRun,
  type KeptRuns,
  type KeptUpdate,
  type Work,
} from './run-file.ts';
import type { Sessions, Turned } from './sessions.ts';
import { ACTS, SEND_CHANGE, type Sendings } from './sending.ts';
import type { Held, IssueBox } from './trial-box.ts';
import type { WholeFile } from './whole-file.ts';
import { without } from './without.ts';

/** The person's yes to the start of an issue, in the journal. */
export const START_ISSUE = 'start issue';
/** And to having a pull request put on its base again, from the last commit of its branch. */
export const SOLVE_PULL = 'solve pull';

interface OfRun {
  readonly run: string;
}

/** The issues that Claude does: one at a time is at work. */
export interface Runs {
  state(): Pick<State, 'runs' | 'unreadableRun' | 'toSolve'>;
  /** Whether one of them goes on now. */
  isAtWork(): boolean;
  /** It answers once it has begun: how it goes is in `state`. */
  readonly begin: (issue: IssueRef & { readonly from?: StartFrom }) => Promise<void>;
  /**
   * The same for a pull request in conflict that this program has opened. Nothing else is asked of
   * the person before it is updated, but what Claude cannot know. `account`: that the page showed.
   */
  readonly solve: (pull: IssueRef & { readonly account: string }) => Promise<void>;
  /** What became of it since it was opened. Undefined when it is as it was. */
  updatedOf(pull: IssueRef): Updated | undefined;
  readonly answer: (
    what: OfRun & { readonly question: string; readonly text: string },
  ) => Promise<void>;
  /** Has something of a finished work changed, by a session of its own. */
  readonly ask: (what: OfRun & { readonly text: string }) => Promise<void>;
  /** Takes away what was done for the last request. */
  readonly back: (what: OfRun) => Promise<void>;
  /** What is being written of a request. `at`: how many there were before it. */
  readonly keep: (what: OfRun & { readonly at: number; readonly text: string }) => Promise<void>;
  /** Ends its processes and leaves the place to the others. What was done is kept. */
  readonly pause: (what: OfRun) => Promise<void>;
  /** The same, and its issue goes back to triage. */
  readonly stop: (what: OfRun) => Promise<void>;
  /** Goes on from where it was, as soon as there is a place. `hint`: what the person tells Claude. */
  readonly again: (what: OfRun & { readonly hint?: string }) => Promise<void>;
  /** What is being written of such a hint. */
  readonly hint: (what: OfRun & { readonly text: string }) => Promise<void>;
  /** Goes on with what the review left, which the person has read. */
  readonly accept: (what: OfRun) => Promise<void>;
  /** The one way in which what was done is deleted, with a new beginning. */
  readonly throwAway: (what: OfRun) => Promise<void>;
  /** Opens its pull request. `notPrivate`: the person has seen what was found, and says that. */
  readonly send: RunSending['send'];
  /** What changed, with its lines. `since`: only for the last request. */
  changes(what: OfRun & { readonly since?: boolean }): readonly ChangedFile[];
  /** The repository was taken off. */
  drop(repository: number): void;
  close(): void;
}

/** From the press of nobody: a short turn, and the work waits for the person already. */
const WHY_MS = 3 * 60_000;
/** Longer than that of an interview: Claude writes, and runs the checks itself. */
const TURN_MS = 30 * 60_000;
const AGAIN_MS = 5_000;

/** With `undefined` a field goes away: only one that a run can be without. */
type Patch = {
  readonly [Key in keyof KeptRun]?:
    KeptRun[Key] | (Partial<Pick<KeptRun, Key>> extends Pick<KeptRun, Key> ? undefined : never);
};
const patched = (run: KeptRun, patch: Patch): KeptRun =>
  Object.fromEntries(
    Object.entries({ ...run, ...patch }).filter(([, value]) => value !== undefined),
  ) as unknown as KeptRun;

/** One passage of the work, from a press of the person to the next thing that waits for them. */
interface Drive {
  readonly id: string;
  readonly stop: AbortController;
  /** Claude's place is another session's. */
  waits: boolean;
}

/** What is known of one only while the program is open. */
interface Shown {
  steps: Live<RunStep>[];
  /** What the red checks printed, for Claude. It is never on the disk. */
  printed: string;
  /** Of the steps that have ended. */
  spent?: number;
  /** Since when the one of now runs. */
  since?: number;
}
const spentOf = ({ spent, since }: Shown): number | undefined =>
  spent === undefined || since === undefined
    ? spent
    : spent + Math.round(performance.now() - since);

const isOfClaude = ({ what }: RunStep) => ['solve', 'after', 'review'].includes(what);
const keptStep = (step: Live<RunStep>) => without(shownStep(step), 'printed');
const pathsOf = (files: readonly ChangedFile[]) => files.map(({ path }) => path);

const seriousIn = (review?: Review) =>
  (review?.findings ?? []).filter(({ serious, is }) => serious && is === 'left');

/** Of a pull request that is open only what comes after its base has moved. */
const ONTO = ['copy', 'base', 'before', 'solve', 'after', 'review', 'fails again', 'last'];
const stepsOf = (
  { checks, onto }: Pick<KeptRun, 'checks' | 'onto'>,
  isAsked = false,
): Live<RunStep>[] => {
  const all = allSteps(checks, isAsked);
  return onto ? ONTO.flatMap((one) => all.filter(({ what }) => what === one)) : all;
};
const allSteps = (checks: readonly string[], isAsked: boolean): Live<RunStep>[] => [
  { what: 'copy', is: 'waiting' },
  { what: 'packages', is: 'waiting' },
  ...checks.map((name) => ({ what: 'before', name, is: 'waiting' }) as const),
  { what: 'test', is: 'waiting' },
  { what: 'fails', is: 'waiting' },
  { what: 'change', is: 'waiting' },
  ...(isAsked ? [{ what: 'asked', is: 'waiting' } as const] : []),
  ...checks.map((name) => ({ what: 'after', name, is: 'waiting' }) as const),
  { what: 'base', is: 'waiting' },
  { what: 'solve', is: 'waiting' },
  { what: 'review', is: 'waiting' },
  { what: 'fails again', is: 'waiting' },
  ...checks.map((name) => ({ what: 'last', name, is: 'waiting' }) as const),
  { what: 'text', is: 'waiting' },
];

const isGoing = (run: KeptRun) => !run.trouble && !run.question && run.at !== 'ready';

type ClaudeStep = 'test' | 'change' | 'solve' | 'asked' | 'review' | 'text';
const CODE_JOB = { does: 'issue', model: RUN_MODEL, skill: RUN_SKILL } as const;
const JOBS = {
  ...{ test: CODE_JOB, change: CODE_JOB, solve: CODE_JOB, asked: CODE_JOB },
  ...{ review: REVIEW_JOB, text: TEXT_JOB },
} as const;
/** What begins each of them. */
const firstOf = (run: KeptRun, what: ClaudeStep): string => {
  if (what === 'review') return reviewCommand();
  if (what === 'text') return textCommand(run.number, run.names ?? 'free');
  return commandOf(run.number, what);
};
/** Of the session that is at work on it now, and of its volume. */
const sessionOf = ({ id, session = id }: KeptRun) => session;
/** It begins as its run does: by that, what is left of it is found when no file tells of it. */
const BEGINS = 24;
const newSession = (id: string) => `${id.slice(0, BEGINS)}${randomBytes(6).toString('hex')}`;
/** A session of its own, which knows nothing of those before it. */
const afresh = (run: KeptRun, at: 'solve' | 'asked' | 'review' | 'text'): Patch => ({
  ...{ at, session: newSession(run.id), filled: false, begun: false },
  ...{ told: false, missed: 0, cut: undefined, owed: firstOf(run, at) },
});

/** In which git has put no marks: with them solved nothing else would show that these are not. */
function apartOf(conflicts: readonly string[], files: readonly ChangedFile[]): KeptRun['apart'] {
  const all = conflicts.flatMap((path) => {
    const file = files.find((one) => one.path === path);
    if (file?.marked) return [];
    return [{ path, inBase: file?.is !== 'new' }];
  });
  return all.length > 0 ? all : undefined;
}

/** What is done again once the person wants something of it changed. */
const AFTER_ASKED: readonly RunStep['what'][] = ['after', 'review', 'fails again', 'last', 'text'];
/** That of a new base is done before the next yes, if there is one. */
const OF_BASE: readonly RunStep['what'][] = ['base', 'solve'];

const withoutIts = (run: KeptRun): Patch =>
  Object.fromEntries(OF_WORK.map((name) => [name, run[name]]));
const workOf = (run: KeptRun): Work =>
  Object.fromEntries(
    Object.entries(withoutIts(run)).filter(([, value]) => value !== undefined),
  ) as unknown as Work;

/** The steps of a work that was read, when something of it is asked to be changed. */
const askedSteps = (run: KeptRun): RunStep[] =>
  stepsOf(run, true).map((step): RunStep => {
    if (OF_BASE.includes(step.what)) return { ...step, is: 'not run' };
    if (AFTER_ASKED.includes(step.what)) return step;
    return run.steps.find(({ what, name }) => what === step.what && name === step.name) ?? step;
  });

/** Ready as the person had read it, and nothing of what came after. */
const restored = (work: Work, before: readonly Work[]): Patch => ({
  ...Object.fromEntries(OF_WORK.map((name) => [name, work[name]])),
  ...{ at: 'ready', session: undefined, owed: undefined, told: false, missed: 0, cut: undefined },
  ...{ conflicts: undefined, apart: undefined, solution: undefined, answer: undefined },
  ...{ question: undefined, trouble: undefined, press: undefined, out: undefined, hint: undefined },
  ...{ isOld: undefined, before: before.length > 0 ? before : undefined },
});

/** Where the last request is for which something was done, or is being done. */
const lastWanted = (asked: readonly KeptRequest[] = []): number =>
  asked.findLastIndex(({ files }) => files?.length !== 0);

/** Only what was begun is a small issue: not what the person has asked for since, or has sent. */
const isLimited = ({ asked, onto }: KeptRun) => !onto && lastWanted(asked) === -1;

/** The last request and what they had read before it, as long as the two can be compared. */
function notYetSeen({ asked = [], before: [read] = [], commit }: KeptRun) {
  const last = asked.at(-1);
  // On another base it would have the changes of the others too.
  const isToSee = last && !last.files && read?.tree !== undefined && read.commit === commit;
  return isToSee ? { last, tree: read.tree } : undefined;
}

/** How the conflicts were solved, and what the reviews after the last one put right. */
function solvedOf({ solved, review }: KeptRun): KeptRun['solved'] {
  const now = review?.findings.filter(({ is }) => is === 'fixed').map(({ what }) => what) ?? [];
  const last = solved?.at(-1);
  const fixed = [...(last?.fixed ?? []), ...now];
  return last && fixed.length > 0 ? [...(solved ?? []).slice(0, -1), { ...last, fixed }] : solved;
}

/** To Claude, for what does not go together with the base: all that comes after is done again. */
const toSolve = (run: KeptRun, { conflicts, files }: Omit<Brought, 'tree'>): Patch => ({
  ...afresh(run, 'solve'),
  ...{ conflicts, apart: apartOf(conflicts, files) },
  ...{ solved: solvedOf(run), review: undefined, accepted: undefined, solution: undefined },
  // That one has its text already, and the press was for this.
  ...(run.onto ? {} : { pull: undefined, press: undefined }),
  ...(run.out && { out: { ...run.out, found: [] } }),
});

/** The lines that change, without those around them, which the base can have changed. */
const changedLines = (files: readonly ChangedFile[]) =>
  JSON.stringify(
    files.map(({ path, is, added, removed, lines = '' }) => [
      ...[path, is, added, removed],
      lines.split('\n').filter((line) => /^[+-]/.test(line)),
    ]),
  );
/** Their lines are too many: two that change as many can be two others. */
const isUnseen = ({ added, lines }: ChangedFile) => added !== undefined && lines === undefined;

/** One that was ready before there was a review goes on to it, when the person wants it. */
function asNow(run: KeptRun): KeptRun {
  const has =
    ({ what, name }: RunStep) =>
    (one: RunStep) =>
      one.what === what && one.name === name;
  const all = stepsOf(
    run,
    run.steps.some(({ what }) => what === 'asked'),
  );
  const others = run.steps.filter((step) => !all.some(has(step)));
  const steps = [...all.map((step) => run.steps.find(has(step)) ?? step), ...others];
  const whole = { ...run, steps };
  return run.at === 'ready' && !run.pull ? patched(whole, afresh(run, 'review')) : whole;
}

export async function createRuns(options: {
  readonly file: WholeFile<KeptRuns>;
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf' | 'readSoon'>;
  readonly next: Pick<Next, 'marked' | 'hasChanged' | 'toStart' | 'toTriage'>;
  readonly journal: Pick<Journal, 'state' | 'onUsable' | 'memory'>;
  readonly acts: Pick<Acts, 'decide'>;
  readonly sessions: Pick<
    Sessions,
    'environment' | 'turn' | 'end' | 'forget' | 'forgetLost' | 'sweep'
  >;
  readonly box: IssueBox;
  readonly sendings: Sendings;
  /** The names of the computer and of its person, which nothing public should have. */
  readonly own: readonly string[];
  readonly trial: () => Trial | undefined;
  readonly againMs?: number;
}): Promise<Runs> {
  const {
    file,
    gh,
    repositories,
    next,
    journal,
    acts,
    sessions,
    box,
    againMs = AGAIN_MS,
  } = options;

  let kept = NO_RUNS;
  let unreadable: string | undefined;
  let drive: Drive | undefined;
  /** Those that go on once there is a place, in the order of the presses. */
  let waiting: readonly string[] = [];
  let closed = false;
  let shown: ReadonlyMap<string, Shown> = new Map();
  const cleaning = new Set<string>();

  // Functions, so that each wait is followed by a fresh look.
  const isAborted = (signal: AbortSignal) => signal.aborted;
  const isClosed = () => closed;
  const isStopped = (now: Drive) => now.stop.signal.aborted;
  const isWaiting = (now: Drive) => now.waits;

  async function load(): Promise<void> {
    const read = await file.read();
    unreadable = read.readable ? undefined : read.path;
    kept = read.readable ? { ...read.content, runs: read.content.runs.map(asNow) } : NO_RUNS;
    shown = new Map(
      kept.runs.map((run) => {
        const { id, steps, spent } = run;
        // Killed while it went on: for how long its last step ran is not known.
        const isKnown = spent !== undefined && (run.stopped !== undefined || !isGoing(run));
        // What ran has ended with the program that ran it.
        const ended = steps.map((step) => ({
          ...step,
          is: step.is === 'running' ? ('stopped' as const) : step.is,
        }));
        return [id, { steps: ended, printed: '', ...(isKnown && { spent }) }];
      }),
    );
  }
  await load();

  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(act: () => Promise<T>): Promise<T> {
    const done = last.then(act);
    last = done.catch(() => undefined);
    return done;
  }

  const runOf = (id: string) => kept.runs.find((run) => run.id === id);
  const withRun = (id: string, patch: Patch): KeptRuns => {
    const { session, repository = 0 } = runOf(id) ?? {};
    const isOver = session !== undefined && 'session' in patch && patch.session !== session;
    return {
      ...kept,
      runs: kept.runs.map((run) => (run.id === id ? patched(run, patch) : run)),
      gone: isOver ? [...kept.gone, { id: session, repository }] : kept.gone,
    };
  };
  /** What is there of one that goes away. */
  const allOf = ({ id, session, repository }: KeptRun) =>
    [id, ...(session === undefined ? [] : [session])].map((one) => ({ id: one, repository }));
  function liveOf(id: string): Shown {
    const one = shown.get(id);
    if (!one) throw new Error('No such issue at work');
    return one;
  }

  /** What is not written has not happened, for the person. */
  async function save(change: KeptRuns): Promise<void> {
    try {
      await file.write(change);
    } catch (error) {
      const { code = 'no code' } = error as NodeJS.ErrnoException;
      console.error(`The issues that Claude does were not written: ${code}`);
      throw new Refusal('not saved');
    }
    kept = change;
  }

  /** What was done is not lost when the disk refuses it. */
  const note = (id: string, patch: Patch): Promise<void> =>
    inTurn(async () => {
      const live = liveOf(id);
      if (patch.steps) live.steps = patch.steps.map((step) => ({ ...step }));
      const change = withRun(id, {
        ...patch,
        steps: live.steps.map(keptStep),
        spent: spentOf(live),
      });
      try {
        await save(change);
      } catch {
        kept = change;
        // The file still names what would be deleted.
        return;
      }
      if ('session' in patch) clean();
    });

  const repositoryOf = (id: number) =>
    repositories.state().repositories.find((one) => one.id === id);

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

  /** What was thrown away leaves the file only once nothing of it is on the computer. */
  function clean(): void {
    for (const one of kept.gone) {
      if (cleaning.has(one.id)) continue;
      cleaning.add(one.id);
      void untilDone(async () => {
        await sessions.forget({ repository: one.repository, session: one.id });
        await box.takeAway(one.id);
        await inTurn(() =>
          save({ ...kept, gone: kept.gone.filter((other) => other.id !== one.id) }),
        );
      }).finally(() => cleaning.delete(one.id));
    }
  }

  /** In one writing with what is still to be deleted of it. */
  const takeOut = (run: KeptRun) => {
    const update = updateOf(run);
    const others = (kept.updated ?? []).filter(
      (one) => isStillOpen(one) && !(update && isSameIssue(one, update)),
    );
    const updated = [...others, ...(update ? [update] : [])];
    return save({
      ...without(kept, 'updated'),
      runs: kept.runs.filter((one) => one !== run),
      gone: [...kept.gone, ...allOf(run)],
      ...(updated.length > 0 && { updated }),
    });
  };

  /** What the person reads before they merge it. */
  function updateOf(run: KeptRun) {
    const { repository, number, onto, out, review } = run;
    if (!onto || !out?.opened) return undefined;
    // The person may not have read what came of it the last time.
    const before = kept.updated?.find((one) => isSameIssue(one, { repository, number }));
    const left = review
      ? review.findings.filter(({ is }) => is === 'left').map(({ what }) => what)
      : (before?.left ?? []);
    const all = [...(before?.solved ?? []), ...(solvedOf(run) ?? [])];
    return { repository, number, at: out.opened.at, solved: all, left } satisfies KeptUpdate;
  }
  /** What is not known to be over stays. */
  function isStillOpen({ repository, number }: IssueRef): boolean {
    const listed = repositoryOf(repository);
    if (!listed) return false;
    const { total, list } = listed.open?.pulls ?? { total: 1, list: [] };
    return total > list.length || list.some((one) => one.number === number);
  }
  /** Its branch is this program's own: another one is its author's to touch. */
  const isOurs = ({ repository, number }: IssueRef): boolean => {
    const memory = journal.memory();
    return memory
      .decisions()
      .some(
        ({ decision, kind, on }) =>
          kind === SEND_CHANGE &&
          on.repository === repository &&
          memory
            .actsFor(decision)
            .some(
              (act) =>
                act.kind === ACTS.pull && act.outcome === 'done' && act.found?.pull === number,
            ),
      );
  };
  const inConflict = (): readonly IssueRef[] =>
    unreadable !== undefined
      ? []
      : repositories.state().repositories.flatMap(({ id: repository, open, profile }) =>
          (open?.pulls.list ?? [])
            .filter(({ conflict, base }) => conflict === 'yes' && base === profile.choices.base)
            .map(({ number }) => ({ repository, number }))
            .filter((one) => !kept.runs.some((run) => isSameIssue(run, one)) && isOurs(one)),
        );

  /** A stop is written first, so that one that is cut in the middle still comes to its end. */
  async function leave(run: KeptRun): Promise<void> {
    await next.toTriage(run);
    await inTurn(async () => {
      if (runOf(run.id)) await save(withRun(run.id, { stopped: 'kept' }));
    });
  }

  const sending = createRunSending({
    ...{ gh, box, journal, acts, repositories, next },
    ...{ sendings: options.sendings, own: options.own },
    runs: {
      ...{ all: () => kept.runs, stepsOf: (id) => liveOf(id).steps, inTurn, note, missing },
      async bring(run, press) {
        refuseStart(run.repository, 'short');
        const steps = liveOf(run.id).steps.filter((step) => !isOnGitHub(step));
        await save(
          withRun(run.id, {
            at: 'base',
            press,
            wasRead: true,
            trouble: undefined,
            missed: 0,
            wentBack: undefined,
          }),
        );
        liveOf(run.id).steps = steps;
        waits(run.id, 'base');
        goOn(run.id);
      },
      async restart(run, press) {
        refuseStart(run.repository, 'short');
        const steps = stepsOf(run);
        await save(
          withRun(run.id, {
            ...{ at: 'before', press, steps, files: [], filled: false, begun: false, told: false },
            ...{ missed: 0, trouble: undefined, commit: undefined, copied: undefined },
            ...{ tree: undefined, tests: undefined, out: undefined, review: undefined },
            ...{ accepted: undefined, solved: undefined, solution: undefined, cut: undefined },
            ...{ conflicts: undefined, apart: undefined, isOld: undefined },
          }),
        );
        liveOf(run.id).steps = steps;
        goOn(run.id);
      },
      // The press was heard, whatever came of it.
      change: ({ id }, { steps, ...patch }) =>
        save(
          withRun(id, {
            ...{ ...patch, press: undefined },
            ...(steps && { steps: steps.map(keptStep) }),
          }),
        ),
      forget: (id) =>
        inTurn(async () => {
          const run = runOf(id);
          if (run) await takeOut(run);
          clean();
        }),
    },
  });

  // Not while another engine leads: what is there can be its own.
  journal.onUsable(() => {
    // What is at work is its own, and is not on the disk yet.
    void inTurn(() => (drive ? Promise.resolve() : load())).then(() => {
      if (kept.runs.length > 0) void sessions.sweep();
      clean();
      for (const run of kept.runs) if (run.stopped === 'leaving') void untilDone(() => leave(run));
      sending.resume();
      // With a file that cannot be read nobody knows whose it is.
      if (unreadable !== undefined) return;
      void untilDone(async () => {
        for (const id of await box.left()) {
          if (runOf(id) || cleaning.has(id)) continue;
          // Claude's first: by the name of the other it is found again after a kill.
          await sessions.forgetLost(id.slice(0, BEGINS));
          await box.takeAway(id);
        }
      });
    });
  });

  /** Those that are done again say nothing of before. */
  function waits(id: string, ...these: readonly RunStep['what'][]): void {
    for (const step of liveOf(id).steps) {
      if (!these.includes(step.what)) continue;
      step.is = 'waiting';
      delete step.ms;
      delete step.printed;
    }
  }

  const stepOf = (id: string, what: RunStep['what'], name?: string): Live<RunStep> => {
    const step = liveOf(id).steps.find((one) => one.what === what && one.name === name);
    if (!step) throw new Error(`No step: ${what}`);
    return step;
  };

  /** One step, whose time is of the whole work too. */
  async function timed(
    id: string,
    step: Live<RunStep>,
    how: Parameters<typeof perform>[1],
    does: () => Promise<Held>,
  ): Promise<Held['is']> {
    const live = liveOf(id);
    live.since = performance.now();
    try {
      return await perform(step, how, does);
    } finally {
      const spent = spentOf(live);
      delete live.since;
      if (spent !== undefined) live.spent = spent;
    }
  }

  /** Runs these checks one after the other, and gives those that are not green. */
  async function check(
    what: 'before' | 'after' | 'last',
    run: KeptRun,
    { signal }: AbortController,
  ) {
    const names: string[] = [];
    const parts: string[] = [];
    for (const name of run.checks) {
      const step = stepOf(run.id, what, name);
      const is = await timed(run.id, step, { signal }, () => box.check(run.id, name, signal));
      if (is === 'stopped') break;
      if (is === 'unclear') throw new Error('A check has not said how it ended');
      if (is === 'green') continue;
      names.push(name);
      if (step.printed !== undefined) parts.push(`$ npm run ${name}\n${step.printed}`);
    }
    return { names, printed: parts.join('\n\n') };
  }

  /** The copy and the checks as they are, before Claude does anything. */
  async function before(run: KeptRun, now: Drive): Promise<Patch> {
    const { stop } = now;
    const { signal } = stop;
    const { id, repository } = run;
    // Nothing was done yet: it begins from what is there now.
    const listed = repositoryOf(repository);
    const checks = listed?.ownChecks ?? run.checks;
    const base = listed?.profile.choices.base ?? run.base;
    liveOf(id).steps = stepsOf({ checks });
    await box.takeAway(id);
    let commit: string | undefined;
    let copied: string | undefined;
    await timed(id, stepOf(id, 'copy'), { signal }, async () => {
      const held = await copyBase({
        ...{ gh, box, id, repository, base, signal },
        onCommit: (one) => (commit = one),
      });
      if (held.is === 'green') copied = await box.keep(id);
      return held;
    });
    if (isStopped(now)) return {};
    const begun = { base, commit, copied, checks };
    const packages = await timed(id, stepOf(id, 'packages'), { signal }, async () => {
      const held = await box.packages(id, signal);
      if (held.is === 'green') await box.keepPackages(id);
      return held;
    });
    if (isStopped(now)) return begun;
    if (packages !== 'green') return { ...begun, trouble: { why: 'no packages' } };
    const { names } = await check('before', { ...run, checks }, stop);
    // Those that did not run have said nothing: all of them run again.
    if (isStopped(now)) return begun;
    if (names.length > 0) return { ...begun, trouble: { why: 'not green before', names } };
    return { ...begun, at: 'test', owed: commandOf(run.number, 'test'), told: false };
  }

  /** The same for a pull request that is open: what it changes is in its branch. */
  async function fromBranch(run: KeptRun, { stop }: Drive): Promise<Patch> {
    const { signal } = stop;
    const { id, repository, number } = run;
    const listed = repositoryOf(repository);
    const checks = listed?.ownChecks ?? run.checks;
    const base = listed?.profile.choices.base ?? run.base;
    liveOf(id).steps = stepsOf({ ...run, checks });
    await box.takeAway(id);
    const one = await ofGitHub(() => readPull(gh, repositories.idsOf(repository), number));
    if (one.is !== 'open') return { trouble: { why: 'pull closed' } };
    if (one.base !== base) return { trouble: { why: 'other now', than: 'base' } };
    if (one.conflict === 'no') return { trouble: { why: 'no conflict' } };
    const { title, body, branch, commit: head } = one;
    let branched: Branched | undefined;
    let trouble: RunTrouble | undefined;
    await timed(id, stepOf(id, 'copy'), { signal }, async () => {
      const came = await copyBranch({ gh, box, id, repository, base, head, signal });
      if ('is' in came) return came;
      if ('trouble' in came) trouble = came.trouble;
      else branched = came;
      return { is: branched ? 'green' : 'stopped', printed: '' };
    });
    if (isAborted(signal)) return {};
    if (trouble) return { trouble };
    if (!branched) return { trouble: { why: 'not copied' } };
    const now = { title, body, pull: { title, body }, onto: { branch, head } };
    return { ...now, ...branched, base, checks, at: 'base' };
  }

  /** What the work rests on can go away while it goes on. */
  function missing(run: KeptRun): RunTrouble | undefined {
    const one = repositoryOf(run.repository);
    if (!one) return { why: 'not listed' };
    if (isToConfirm(one)) return { why: 'to confirm' };
    const than = otherThan(run);
    return than && { why: 'other now', than };
  }

  /** What is another now than when it began. The text is what the person has read of it. */
  function otherThan(run: KeptRun): WhatItRestsOn | undefined {
    const marked = next.marked(run);
    const isRead = !marked || (marked.title === run.title && marked.body === run.body);
    if (!isRead || next.hasChanged(run)) return 'text';
    const listed = repositoryOf(run.repository);
    if (!listed || run.at === 'before') return undefined;
    if (listed.profile.choices.base !== run.base) return 'base';
    const isSame = JSON.stringify(listed.ownChecks) === JSON.stringify(run.checks);
    return isSame ? undefined : 'checks';
  }

  /** Says to Claude what is owed, and waits for the end of its turn. */
  async function claude(run: KeptRun, now: Drive, what: ClaudeStep): Promise<Patch> {
    const { id, repository, filled, begun, owed = '' } = run;
    const { signal } = now.stop;
    const thing = { repository, session: sessionOf(run) };
    const live = liveOf(id);
    let asked: Asked | undefined;
    let gaveUp: GaveUp | undefined;
    let review: Review | undefined;
    let written: Written | undefined;
    let solution: string | undefined;
    let answer: Answered | undefined;
    const request = run.asked?.at(-1);
    const isSentBack = what === 'asked' && owed !== firstOf(run, what);
    const words = [
      run.told ? interruptedWords(owed) : owed,
      ...(live.printed === '' ? [] : [printedWords(live.printed)]),
      ...(isSentBack && request ? [answerAsked(request.text)] : []),
    ];

    now.waits = true;
    const working = Promise.withResolvers<undefined>();
    const stopped = Promise.withResolvers<Turned>();
    const turn = sessions.turn({
      ...{ ...thing, ...JOBS[what], limitMs: TURN_MS },
      text: words.join('\n\n'),
      material: () => Promise.resolve(''),
      ...(filled ? {} : { files: async () => ({ issue: id, ...(await givenTo(run, what)) }) }),
      ...(filled && !begun ? { isNew: true } : {}),
      isMeant: () => !signal.aborted && !missing(run),
      onWork: () => {
        now.waits = false;
        working.resolve(undefined);
      },
      onFilled: () => note(id, { filled: true }),
      onReady: () =>
        note(id, { begun: true, told: true, ...(what === 'text' ? {} : { isOld: true }) }),
      onSaid: (said) => {
        if (said.is === 'asked') asked ??= said.asked;
        if (said.is === 'gave up') gaveUp ??= said.gaveUp;
        if (said.is === 'reviewed') review ??= said.review;
        if (said.is === 'wrote') written ??= said.written;
        if (said.is === 'solved') solution = said.words;
        if (said.is === 'answered') answer = said.answer;
      },
    });
    const onStop = () => {
      // One that waits for its place has nothing to end, and is not meant any more.
      if (now.waits) stopped.resolve({ how: 'stopped' });
      else void sessions.end(thing);
    };
    signal.addEventListener('abort', onStop);
    if (signal.aborted) onStop();
    const first = await Promise.race([working.promise, stopped.promise, turn]);
    if (first) {
      const trouble = missing(run) ?? troubleOf(first);
      return signal.aborted ? {} : { trouble };
    }

    const step = stepOf(id, what);
    let turned: Turned = { how: 'unexpected' };
    await timed(id, step, { signal, adds: true }, async () => {
      turned = await turn;
      const isGiven = what === 'text' ? written : (review ?? run.review);
      const isMissing = (what === 'review' || what === 'text') && !isGiven;
      const isDone = turned.how === 'done' && !gaveUp && !isMissing;
      return { is: isDone ? 'green' : 'stopped', printed: '' };
    });
    live.printed = '';
    const said = {
      ...{ owed: undefined, told: false },
      ...(solution !== undefined && { solution }),
      ...(answer && { answer }),
    };
    // What it gave is good, however its turn ended.
    if (gaveUp) {
      if (what === 'asked') {
        await sessions.end(thing);
        return untouched(run, { words: gaveUp.words, notTried: '', notTriedInPull: '' });
      }
      // A conflict is Claude's to solve: it can always be asked again.
      const why = what === 'solve' ? 'blocked' : gaveUp.why;
      return { ...said, owed: GO_ON, trouble: { why: 'gave up', gaveUp: { ...gaveUp, why } } };
    }
    if (asked) {
      if (!signal.aborted) step.is = 'waiting';
      return { ...said, question: { ...asked, id: randomUUID() } };
    }
    const isOver = turned.how === 'done';
    // The program tries what it did only once nothing of it is at work.
    if (isOver || review || written) await sessions.end(thing);
    if (written) return { ...said, ...finished(run, written) };
    // What the person accepted was of the review before.
    if (review) return { ...said, review, accepted: undefined };
    if (isOver) {
      const isOwed = what === 'text' || (what === 'review' && !run.review);
      return isOwed ? { ...said, ...missed(run, 'nothing given', []) } : said;
    }
    if (signal.aborted) return {};
    if (turned.how === 'no session' && begun) {
      // What it was told is lost with it, but not what it did.
      const command = firstOf(run, what);
      const all = owed.startsWith(command) ? owed : `${command}\n\n${owed}`;
      return { begun: false, told: false, owed: all };
    }
    return { trouble: missing(run) ?? troubleOf(turned) };
  }

  /**
   * Claude says what does not go, in the session that had tried, which can change nothing now. That
   * the work has stopped is written already: cut here, it is as if Claude had not said it.
   */
  async function askWhy(run: KeptRun, now: Drive): Promise<void> {
    const { id, repository, at, owed, trouble, begun } = run;
    if (trouble?.why !== 'failed twice' || owed === undefined) return;
    if (!begun || !(at in JOBS)) return;
    const thing = { repository, session: sessionOf(run) };
    const live = liveOf(id);
    const step: Live<RunStep> = { what: 'why', is: 'waiting' };
    live.steps.push(step);
    const over = AbortSignal.any([now.stop.signal, AbortSignal.timeout(WHY_MS)]);
    let words: string | undefined;
    now.waits = true;
    const working = Promise.withResolvers<undefined>();
    const turn = sessions.turn({
      ...{ ...thing, ...JOBS[at as ClaudeStep], does: 'why', limitMs: WHY_MS },
      text: whyWords(live.printed === '' ? owed : `${owed}\n\n${printedWords(live.printed)}`),
      material: () => Promise.resolve(''),
      isMeant: () => !over.aborted && !missing(run),
      onWork: () => {
        now.waits = false;
        working.resolve(undefined);
      },
      onSaid: (said) => {
        if (said.is === 'told why') words ??= said.words;
      },
    });
    const onOver = () => {
      // One that waits for its place has nothing to end, and is not meant any more.
      if (isWaiting(now)) working.resolve(undefined);
      else void sessions.end(thing);
    };
    over.addEventListener('abort', onOver);
    if (over.aborted) onOver();
    await Promise.race([working.promise, turn]);
    if (isWaiting(now)) step.is = 'stopped';
    else {
      await timed(id, step, { signal: over }, async () => {
        await turn;
        return { is: words === undefined ? 'stopped' : 'green', printed: '' };
      });
      // What it gave is good, however its turn ended.
      if (words !== undefined) step.is = 'green';
      // Who goes on with the task has other tools.
      await sessions.end(thing);
    }
    now.waits = false;
    // Its time goes on, and the session can be at work again by then.
    over.removeEventListener('abort', onOver);
    if (!isClosed()) await note(id, words === undefined ? {} : { trouble: { ...trouble, words } });
  }

  /** What a session of its own finds beside the repository. */
  async function givenTo(run: KeptRun, what: ClaudeStep): Promise<Given> {
    const { number, title, body, checks, tree, conflicts = [], apart = [], onto, asked } = run;
    // Who changes what the person asks knows what was found in what they had read.
    const review = what === 'asked' ? run.before?.[0]?.review : run.review;
    const change = tree !== undefined && { tree };
    const found = review ? [reviewFile(number, review)] : [];
    if (what === 'text') return { plan: [ticketOf(run), ...found], ...change };
    if (what === 'review') {
      const ticket = ticketOf({ ...run, isLimited: isLimited(run) });
      const read = notYetSeen(run);
      const since = read && tree ? await box.between(run.id, read.tree, tree) : [];
      const tests = testsFile(number, since);
      return { plan: [ticket, ...found, ...(tests ? [tests] : [])], ...change };
    }
    const isSolving = what === 'solve';
    const isAsked = what === 'asked';
    const words = { title, body, checks, tests: checks.filter(isTestCheck), asked, isAsked };
    const text = planOf({
      ...{ ...words, ...(isSolving && { conflicts, apart }) },
      ...{ isPull: !!onto, isLimited: isLimited(run) },
    });
    return {
      plan: [{ name: planName(number), text }, ...(isAsked ? found : [])],
      ...((isSolving || isAsked) && change),
    };
  }

  /** Of the text all is known, but whether the repository would take its title. */
  function finished(run: KeptRun, written: Written): Patch {
    const { review = { findings: [], notTried: '' }, names = 'free' } = run;
    const pull = pullOf(written, { ...run, review });
    if (!isNamed(pull.title, names)) return missed(run, 'other title', []);
    // The way back is one step long.
    return { at: 'ready', pull, session: undefined, before: run.before?.slice(0, 1) };
  }

  /** What was not good goes back to Claude once. The second time the person sees it. */
  function missed(run: KeptRun, of: Missed, names: readonly string[], said = ''): Patch {
    liveOf(run.id).printed = said;
    const isMoved = run.at === 'solve' || run.at === 'moved';
    const ofOthers = isMoved ? missedSolving : missedWords;
    const words = { review: missedReview, asked: missedAsked }[run.at as string] ?? ofOthers;
    const again = { owed: words(of, names), told: false };
    return run.missed === 0
      ? { ...again, missed: 1 }
      : { ...again, trouble: { why: 'failed twice', of } };
  }

  /** What the program runs nothing of, and shows. */
  function unfit(run: KeptRun, files: readonly ChangedFile[]): RunTrouble | undefined {
    const untouchable = pathsOf(files.filter(isProtected));
    if (untouchable.length > 0) return { why: 'protected', files: untouchable };
    const hidden = pathsOf(files.filter(isHidden));
    if (hidden.length > 0) return { why: 'not text', files: hidden };
    return isLimited(run) && isTooLarge(files) ? { why: 'change too large' } : undefined;
  }

  /** The tests that are in the copy are seen to fail. Otherwise it gives what to do about it. */
  async function failing(
    run: KeptRun,
    { signal }: AbortController,
    what: 'fails' | 'fails again',
  ): Promise<Patch | undefined> {
    const is = await timed(run.id, stepOf(run.id, what), { signal }, async () => {
      let other: Held['is'] = 'red';
      for (const name of run.checks.filter(isTestCheck)) {
        const held = await box.check(run.id, name, signal);
        if (held.is === 'red' || held.is === 'stopped') return { is: 'green', printed: '' };
        if (held.is !== 'green') other = held.is;
      }
      return { is: other, printed: '' };
    });
    if (signal.aborted) return {};
    if (is === 'too long') return { trouble: { why: 'too long' } };
    if (is === 'unclear') return { trouble: { why: 'unexpected' } };
    return is === 'green' ? undefined : missed(run, 'test passes', []);
  }

  /** All the checks, on the change that is in the copy. */
  async function passing(
    run: KeptRun,
    stop: AbortController,
    what: 'after' | 'last',
  ): Promise<Patch | undefined> {
    waits(run.id, what);
    const red = await check(what, run, stop);
    if (stop.signal.aborted) return {};
    return red.names.length > 0 ? missed(run, 'checks red', red.names, red.printed) : undefined;
  }

  /** The change as the review left it. All is seen again: nothing of before is believed of it. */
  async function lookAgain(run: KeptRun, { stop }: Drive): Promise<Patch> {
    const { id, review, accepted } = run;
    const { tree, files } = await box.read(id, sessionOf(run));
    const trouble = unfit(run, files);
    if (trouble?.why === 'change too large' && !run.cut) {
      return { files, owed: TOO_LARGE, told: false, cut: true };
    }
    if (trouble) return { files, trouble };
    const seen = { files, tree };
    if (seriousIn(review).length > 0 && !accepted) return { ...seen, trouble: { why: 'serious' } };

    const done = await proved({ ...run, files, tree }, stop);
    const asked = done.is === 'seen' ? await sinceRead(run, tree) : {};
    if (asked === 'nothing') return untouched(run, run.answer);
    // One that is open has its text, which stays as the person has read it.
    const following: Patch = run.onto ? { at: 'ready', session: undefined } : afresh(run, 'text');
    return { ...seen, ...(done.is === 'seen' ? following : {}), ...done.patch, ...asked };
  }

  /** The tests of a change are seen to fail without the rest of it, and all the checks to pass. */
  async function proved(
    run: KeptRun,
    stop: AbortController,
  ): Promise<{ readonly is: 'seen' | 'not seen'; readonly patch: Patch }> {
    const { id, files, tree = '', tests } = run;
    const own = pathsOf(files.filter(({ path }) => isTestFile(path)));
    const now = await box.only(id, tree, own);
    waits(id, 'fails again');
    if (now === tests) stepOf(id, 'fails again').is = 'not run';
    else {
      await box.put(id, now);
      const wrong = await failing(run, stop, 'fails again');
      if (wrong) return { is: 'not seen', patch: wrong };
    }
    await box.put(id, tree);
    const wrong = await passing(run, stop, 'last');
    return wrong ? { is: 'not seen', patch: wrong } : { is: 'seen', patch: { tests: now } };
  }

  /** Puts the change on the base as it is now, when that has moved. */
  async function onBase(run: KeptRun, now: Drive): Promise<Patch> {
    const { id, repository, base, commit, tree, copied, pull, press, onto } = run;
    const { signal } = now.stop;
    const following: Patch = pull ? { at: 'ready' } : afresh(run, 'review');
    // One that an older version has begun can be without.
    if (commit === undefined || tree === undefined || copied === undefined) return following;
    const since = await ofGitHub(() => baseSince(gh, { repository, base, commit }));
    if (typeof since !== 'string') return { trouble: since };
    // One that was stopped on its way has the files of another already.
    const isAsItCame = ['waiting', 'not run'].includes(stepOf(id, 'base').is);
    if (since === 'same' && isAsItCame) {
      // Its base went back to where it had begun.
      if (onto && run.files.length === 0) return { trouble: { why: 'no conflict' } };
      for (const what of ['base', 'solve'] as const) {
        const step = stepOf(id, what);
        if (step.is === 'waiting') step.is = 'not run';
      }
      return following;
    }
    if (isStopped(now)) return {};

    let last = commit;
    let kept = copied;
    let brought: Brought | undefined;
    await timed(id, stepOf(id, 'base'), { signal }, async () => {
      const held = await copyBase({
        ...{ gh, box, id, repository, base, signal },
        onCommit: (one) => (last = one),
      });
      if (held.is !== 'green') return held;
      kept = await box.keep(id);
      const packages = await box.packages(id, signal);
      if (packages.is !== 'green') return packages;
      await box.keepPackages(id);
      brought = await box.bring(id, copied, tree);
      return held;
    });
    if (isStopped(now)) return {};
    if (!brought) return { trouble: { why: 'no packages' } };
    // A base that is red by itself is not the fault of the change.
    waits(id, 'before');
    const { names } = await check('before', run, now.stop);
    if (isStopped(now)) return {};
    if (names.length > 0) return { trouble: { why: 'not green before', names } };

    const { files, conflicts } = brought;
    const moved = { commit: last, copied: kept, tree: brought.tree };
    if (conflicts.length > 0) {
      waits(id, 'solve', 'after', 'review', 'fails again', 'last', 'text');
      return { ...moved, ...toSolve(run, brought) };
    }
    if (files.length === 0) return { trouble: { why: 'already there' } };
    const trouble = unfit(run, files);
    if (trouble) return { files, trouble };
    stepOf(id, 'solve').is = 'not run';
    if (!pull) return { ...moved, files, ...following };
    if (onto) for (const step of liveOf(id).steps) if (isOfClaude(step)) step.is = 'not run';
    // The yes was to what the person has read. That for one that is open was to having it done.
    const isSame = !files.some(isUnseen) && changedLines(files) === changedLines(run.files);
    const isAsRead = onto !== undefined || isSame;
    return { ...moved, files, at: 'moved', missed: 0, press: isAsRead ? press : undefined };
  }

  /** All is seen again on the new base. What is not as it was is Claude's to put right. */
  async function onMoved(run: KeptRun, { stop }: Drive): Promise<Patch> {
    const { is, patch } = await proved(run, stop);
    if (is === 'seen') return { ...patch, at: 'ready' };
    if (patch.owed === undefined) return patch;
    waits(run.id, 'solve', 'after', 'review', 'fails again', 'last', 'text');
    const solve = toSolve(run, { conflicts: [], files: [] });
    return { ...solve, owed: `${firstOf(run, 'solve')}\n\n${patch.owed}` };
  }

  /** What is different now from what the person had read, the first time that all of it is proven. */
  async function sinceRead(run: KeptRun, tree: string): Promise<Patch | 'nothing'> {
    const { id, asked = [], answer } = run;
    const read = notYetSeen(run);
    if (!read) return {};
    if (read.tree === tree) return 'nothing';
    const files = await box.between(id, read.tree, tree);
    return {
      asked: [...asked.slice(0, -1), { ...read.last, ...(answer && { answer }), files }],
      answer: undefined,
    };
  }

  /** Nothing is changed for what was asked: the work is as the person had read it. */
  function untouched(run: KeptRun, answer: Answered | undefined): Patch {
    const { asked = [], before: [read, ...others] = [] } = run;
    if (!read) return { trouble: { why: 'unexpected' } };
    const last = asked.slice(-1).map((one) => ({ ...one, ...(answer && { answer }), files: [] }));
    return { ...restored(read, others), asked: [...asked.slice(0, -1), ...last] };
  }

  /** What Claude did for what the person wants changed. It goes on as any other change. */
  async function lookAsked(run: KeptRun, { stop }: Drive): Promise<Patch> {
    const { id, answer, before: [read] = [] } = run;
    const { tree, files } = await box.read(id, sessionOf(run));
    const isSame = tree === read?.tree;
    if (!isSame && files.length === 0) return { files, ...missed(run, 'nothing changed', []) };
    const trouble = isSame ? undefined : unfit(run, files);
    if (trouble) return { files, trouble };
    if (!answer) return { files, ...missed(run, 'nothing given', []) };
    if (isSame) return untouched(run, answer);
    await box.put(id, tree);
    const wrong = await passing(run, stop, 'after');
    return { files, ...(wrong ?? { tree, ...afresh(run, 'review') }) };
  }

  /** What Claude made of the two. It goes on as any other change. */
  async function lookSolved(run: KeptRun, { stop }: Drive): Promise<Patch> {
    const { id, solution, conflicts = [], apart, solved = [] } = run;
    const { tree, files } = await box.read(id, sessionOf(run));
    const trouble = unfit(run, files);
    if (trouble?.why === 'change too large') {
      return { files, ...missed(run, 'too large now', []) };
    }
    if (trouble) return { files, trouble };
    if (files.length === 0) return { files, ...missed(run, 'nothing changed', []) };
    const marked = pathsOf(files.filter((file) => file.marked));
    if (marked.length > 0) return { files, ...missed(run, 'still in conflict', marked) };
    if (solution === undefined) return { files, ...missed(run, 'nothing given', []) };
    await box.put(id, tree);
    const wrong = await passing(run, stop, 'after');
    if (wrong) return { files, ...wrong };
    const ends = apart?.map(({ path, inBase }) => {
      const file = files.find((one) => one.path === path);
      return { path, stays: file ? file.is !== 'deleted' : inBase };
    });
    const now = { files: conflicts, words: solution, ...(ends && { apart: ends }) };
    const all = [...solved, now];
    return {
      ...{ files, tree, solved: all, conflicts: undefined, apart: undefined, solution: undefined },
      ...afresh(run, 'review'),
    };
  }

  /** Looks at what Claude did, and tries it on the copy that Claude does not reach. */
  async function look(run: KeptRun, { stop }: Drive, what: 'test' | 'change'): Promise<Patch> {
    const { id, tests } = run;
    const { tree, files } = await box.read(id, id, tests);
    const trouble = unfit(run, files);
    if (trouble) return { files, trouble };
    if (files.length === 0 || tree === tests) {
      return { files, ...missed(run, 'nothing changed', []) };
    }
    if (what === 'test') {
      const others = files.filter(({ path, is }) => is === 'deleted' || !isTestFile(path));
      if (others.length > 0) return { files, ...missed(run, 'not only tests', pathsOf(others)) };
    }
    await box.put(id, tree);

    if (what === 'change') {
      const wrong = await passing(run, stop, 'after');
      return { files, ...(wrong ?? { tree, at: 'base', missed: 0 }) };
    }
    const wrong = await failing(run, stop, 'fails');
    if (wrong) return { files, ...wrong };
    const command = commandOf(run.number, 'change');
    return { files, tests: tree, at: 'change', missed: 0, owed: command, told: false };
  }

  /** What is there when it stops, for the person to see. */
  async function seen(run: KeptRun): Promise<Patch> {
    const { id, repository, filled, tests, at } = run;
    // On a new base they are read when the change is on it.
    if (!filled || at === 'base' || at === 'moved') return {};
    const session = sessionOf(run);
    try {
      await sessions.end({ repository, session });
      await box.end(id);
      // Who writes the text changes nothing.
      if (at === 'text') return {};
      const locked = at === 'review' || at === 'solve' || at === 'asked' ? [] : [tests];
      return { files: (await box.read(id, session, ...locked)).files };
    } catch {
      return {};
    }
  }

  function part(run: KeptRun, now: Drive): Promise<Patch> {
    const trouble = missing(run);
    if (trouble) return Promise.resolve({ trouble });
    if (run.at === 'test' || run.at === 'change') {
      return run.owed === undefined ? look(run, now, run.at) : claude(run, now, run.at);
    }
    if (run.at === 'base') return onBase(run, now);
    if (run.at === 'moved') return onMoved(run, now);
    if (run.at === 'solve' && run.owed === undefined) return lookSolved(run, now);
    if (run.at === 'asked' && run.owed === undefined) return lookAsked(run, now);
    if (run.at === 'review' && run.owed === undefined) return lookAgain(run, now);
    if (run.at !== 'before' && run.at !== 'ready') return claude(run, now, run.at);
    return run.onto ? fromBranch(run, now) : before(run, now);
  }

  async function work(now: Drive): Promise<void> {
    // What a program that was killed asked for can be still there, and has the same name.
    const { id } = now;
    liveOf(id).steps = liveOf(id).steps.filter(({ what }) => what !== 'why');
    await box.end(id).catch(() => undefined);
    for (;;) {
      const run = runOf(id);
      if (!run || isClosed() || !isGoing(run)) return;
      let patch: Patch;
      try {
        patch = await part(run, now);
      } catch (error) {
        const isKnown = error instanceof Trouble;
        // Its name alone: the words of an error can hold what a repository said.
        if (!isKnown) {
          console.error(`An issue did not go on: ${error instanceof Error ? error.name : ''}`);
        }
        const isCopy = stepOf(id, 'copy').is !== 'green';
        const why = isCopy ? 'not copied' : 'unexpected';
        patch = { trouble: isKnown ? error.trouble : { why } };
      }
      // The program is closing: what is not known to have ended is done again.
      if (isClosed()) return;
      if (isStopped(now) && !patch.trouble) patch = { ...patch, trouble: { why: 'paused' } };
      const late = patch.at === 'ready' ? missing(run) : undefined;
      if (late) patch = { ...(patch.files && { files: patch.files }), trouble: late };
      if ((patch.trouble ?? patch.question) && !patch.files) {
        patch = { ...(await seen(runOf(id) ?? run)), ...patch };
      }
      if (isClosed()) return;
      await note(id, patch.files ? { ...patch, isOld: undefined } : patch);
      const last = runOf(id);
      if (last && !isStopped(now) && !isClosed()) await askWhy(last, now);
    }
  }

  const interrupt = (id: string): Promise<void> =>
    inTurn(async () => {
      const run = runOf(id);
      if (!run || run.stopped || !isGoing(run)) return;
      const spent = spentOf(liveOf(id));
      await save(withRun(id, { spent, trouble: { why: 'interrupted' } }));
    });

  /** Now, or when the one that has the place leaves it. */
  function goOn(id: string): void {
    if (drive) {
      waiting = [...waiting, id];
      return;
    }
    const now: Drive = { id, stop: new AbortController(), waits: false };
    drive = now;
    void work(now).finally(() => {
      drive = undefined;
      const { at, press, trouble, stopped } = runOf(id) ?? {};
      if (at === 'ready' && press && !trouble && !stopped && !isClosed()) {
        // Why it does not go is on its page.
        void sending.send({ run: id, ...press }).catch(() => undefined);
      }
      const [following, ...others] = waiting;
      waiting = others;
      if (following !== undefined && !isClosed()) goOn(following);
    });
  }
  const isActive = (id: string) => drive?.id === id || waiting.includes(id);

  function refuseStart(repository: number, size: Size, runs?: readonly RunState[]): void {
    const why = whyNotStart({
      size,
      repository: repositoryOf(repository),
      ...(runs ? { runs } : {}),
      trial: options.trial(),
      journal: journal.state(),
      environment: sessions.environment(),
    });
    if (why) throw new Refusal(why);
  }

  /** In one writing with the end of `there`: no issue has ever two works, or none. */
  async function start(
    what: IssueRef & Pick<KeptRun, 'title' | 'url' | 'body' | 'pull' | 'onto' | 'press'>,
    { name, ownChecks: checks = [], profile }: RepositoryState,
    there?: KeptRun,
  ): Promise<void> {
    const id = randomUUID();
    const { base, names } = profile.choices;
    const steps = stepsOf({ ...what, checks });
    const first: KeptRun = {
      ...{ ...what, id, name, base, checks, at: 'before', steps, files: [] },
      ...{ filled: false, begun: false, told: false, missed: 0, spent: 0 },
      ...(names && { names }),
    };
    await save({
      ...kept,
      runs: [...kept.runs.filter((other) => other !== there), first],
      gone: [...kept.gone, ...(there ? allOf(there) : [])],
    });
    shown = new Map(shown).set(id, { steps, printed: '', spent: 0 });
    goOn(id);
    clean();
  }

  function asked(id: string): KeptRun {
    const run = runOf(id);
    if (!run) throw new Refusal('moved on');
    return run;
  }
  const change = ({ id }: KeptRun, patch: Patch) => save(withRun(id, patch));

  /** What its person wants back: more attempts, and its files as they have to be. */
  const resumed = (run: KeptRun, hint = run.hint): Patch => ({
    ...owedTo(run, hint),
    ...{ trouble: undefined, missed: 0, cut: undefined, names: namesOf(run), hint: undefined },
    // After a stop the person is asked again before it goes to GitHub.
    ...(run.onto ? {} : { press: undefined }),
  });

  /** One of before this was asked has none. */
  const namesOf = (run: KeptRun) =>
    run.names ?? repositoryOf(run.repository)?.profile.choices.names;

  function owedTo({ at, trouble, review, owed = '' }: KeptRun, hint = ''): Patch {
    if (at === 'asked' && trouble?.why === 'failed twice' && trouble.of === 'too large now') {
      // An older version wanted it smaller: there is no limit any more, and it is looked at as it is.
      return { owed: hint.trim() === '' ? undefined : hintWords(hint), told: false };
    }
    if (trouble && takesHint(trouble) && hint.trim() !== '') {
      return { owed: `${owed}\n\n${hintWords(hint)}`.trim(), told: false };
    }
    if (trouble?.why === 'serious') {
      return { owed: correctWords(seriousIn(review)), told: false };
    }
    if (trouble?.why !== 'protected' && trouble?.why !== 'not text') return {};
    const words = at === 'review' ? undoneReview : undoWords;
    return { owed: words(trouble.files), told: false };
  }

  function whyNotGoOn(run: KeptRun): WhyNotGoOn | undefined {
    const { trouble } = run;
    if (trouble?.why === 'other now' && trouble.than === 'history') return trouble.than;
    // Those are looked at anew: they can be as they were again.
    if (trouble && trouble.why !== 'other now' && !canGoOn(trouble)) return 'trouble';
    return otherThan(run);
  }

  function nowOf(run: KeptRun): RunNow {
    if (drive?.id === run.id) {
      if (isStopped(drive)) return { is: run.stopped ? 'stopping' : 'pausing' };
      return { is: drive.waits ? 'waiting' : 'at work' };
    }
    if (waiting.includes(run.id)) return { is: 'waiting' };
    // A pull request can have been opened while the stop was being written.
    const now = run.stopped && !run.out?.opened ? undefined : sending.nowOf(run);
    if (now) return now;
    if (run.stopped) {
      const cannot = whyNotGoOn(run);
      const onGitHub = sending.leftOf(run);
      if (onGitHub === 'reading') return { is: 'stopping' };
      return { is: 'stopped', ...(cannot && { cannot }), ...(onGitHub && { onGitHub }) };
    }
    const than = otherThan(run);
    if (than && (!run.trouble || canGoOn(run.trouble))) {
      return { is: 'held', trouble: { why: 'other now', than } };
    }
    if (run.trouble) return { is: 'held', trouble: run.trouble };
    if (run.question) return { is: 'question', question: run.question };
    if (run.at === 'ready') return { is: 'ready' };
    // Its file says that it goes on, and nothing does.
    return { is: 'held', trouble: { why: 'interrupted' } };
  }

  /** Nothing of it is on GitHub, nor on its way there. */
  const isHere = ({ id, out, onto }: KeptRun) =>
    !onto && !out?.made && !out?.yes && !out?.opened && !sending.isWeighed(id);
  const canAsk = (run: KeptRun) =>
    run.at === 'ready' && !run.stopped && !run.trouble && run.tree !== undefined && isHere(run);

  function backOf(run: KeptRun): Back | undefined {
    const [read] = run.before ?? [];
    if (!read || run.stopped || drive?.id === run.id || !isHere(run)) return undefined;
    // In its turn to go on it is only what was not begun.
    if (waiting.includes(run.id) && (run.at !== 'asked' || run.filled)) return undefined;
    const base = liveOf(run.id).steps.find(({ what }) => what === 'base')?.is ?? 'waiting';
    const isOnItsBase = read.commit === run.commit && ['waiting', 'not run'].includes(base);
    return isOnItsBase ? 'as it was' : 'on the new base';
  }

  /** What the person asked for is answered once there is all to read, and not when it is proven. */
  const askedOf = ({ id, asked = [], at }: KeptRun): readonly Requested[] => {
    const isBase = ({ what, is }: RunStep) => what === 'base' && is === 'not run';
    const isWritten = at !== 'text' || !liveOf(id).steps.some(isBase);
    return asked.map(({ text, answer, files }, index) => ({
      text,
      ...((isWritten || index < asked.length - 1) && {
        ...(answer && { answer: without(answer, 'notTriedInPull') }),
        ...(files && { files: files.map((one) => without(one, 'lines')) }),
      }),
    }));
  };

  const stateOf = (run: KeptRun): RunState => {
    const { id, repository, number, title, url, name, base, commit } = run;
    const spent = spentOf(liveOf(id));
    const back = backOf(run);
    const solved = solvedOf(run);
    return {
      ...{ id, repository, number, title, url, name, base },
      ...(commit === undefined ? {} : { commit }),
      steps: liveOf(id).steps.map(shownStep),
      again: (run.missed > 0 || run.cut === true) && run.at !== 'ready',
      files: run.files.map((one) => without(one, 'lines')),
      ...sending.outOf(run),
      ...(run.asked && { asked: askedOf(run) }),
      ...(canAsk(run) && { canAsk: true as const }),
      ...(back && { back }),
      ...(run.wentBack && { wentBack: run.wentBack }),
      ...(run.unsent !== undefined && { unsent: run.unsent }),
      ...(run.hint !== undefined && { hint: run.hint }),
      ...(run.onto && { ofPull: true as const }),
      ...(solved && { solved }),
      ...(run.isOld && { isOld: true as const }),
      ...(run.wasRead && { wasRead: true as const }),
      ...(spent !== undefined && { spent }),
      ...(run.review && { review: run.review }),
      ...(run.pull && { pull: run.pull }),
      now: nowOf(run),
    };
  };
  const states = () => kept.runs.map(stateOf);

  return {
    state: () => ({
      runs: states(),
      toSolve: inConflict(),
      ...(unreadable === undefined ? {} : { unreadableRun: unreadable }),
    }),

    isAtWork: () => drive !== undefined,

    begin: ({ repository, number, from }) =>
      inTurn(async () => {
        const issue = { repository, number };
        const there = kept.runs.find((one) => isSameIssue(one, issue));
        // The same press, twice.
        if (there && !there.stopped) return;
        if (unreadable !== undefined) throw new Refusal('unreadable');
        refuseStart(repository, next.marked(issue)?.size ?? 'short', states());
        const one = await next.toStart(repositories.idsOf(repository), number);
        // Something can have changed while GitHub answered.
        refuseStart(repository, one.size);
        const listed = repositoryOf(repository);
        if (!listed?.ownChecks) throw new Refusal('not listed');
        // Its stop is not at its end yet, or its pull request can be there.
        const { yes: asked, opened } = there?.out ?? {};
        if (there?.stopped === 'leaving' || asked !== undefined || opened) {
          throw new Refusal('moved on');
        }
        if (there && from === undefined) throw new Refusal('has work');
        const isToGoOn = from === 'there';
        if (isToGoOn && (!there || whyNotGoOn(there))) throw new Refusal('moved on');
        const { title, url, body, size } = one;
        const text = createHash('sha256')
          .update(JSON.stringify([title, body]))
          .digest('hex');
        const on = { repository, what: 'issue', id: number } as const;
        const yes = { decision: randomUUID(), kind: START_ISSUE, on, size, text };
        if (!acts.decide({ entry: 'decision', ...yes })) throw new Refusal('not written');
        if (there && isToGoOn) {
          await change(there, { ...resumed(there), stopped: undefined });
          sending.letGo(there.id);
          clean();
          goOn(there.id);
          return;
        }
        await start({ repository, number, title, url, body }, listed, there);
      }),

    solve: ({ repository, number, account }) =>
      inTurn(async () => {
        const pull = { repository, number };
        // The same press, twice.
        if (kept.runs.some((one) => isSameIssue(one, pull))) return;
        if (unreadable !== undefined) throw new Refusal('unreadable');
        refuseStart(repository, 'short', states());
        if (!isOurs(pull)) throw new Refusal('moved on');
        const one = await readPull(gh, repositories.idsOf(repository), number);
        // Something can have changed while GitHub answered.
        refuseStart(repository, 'short');
        const listed = repositoryOf(repository);
        if (!listed?.ownChecks) throw new Refusal('not listed');
        const isAsShown = one.is === 'open' && one.conflict !== 'no' && one.account === account;
        if (!isAsShown || one.base !== listed.profile.choices.base) throw new Refusal('moved on');
        const { title, url, body, branch, commit } = one;
        const on = { repository, what: 'pull', id: number } as const;
        const yes = { decision: randomUUID(), kind: SOLVE_PULL, on, commit };
        if (!acts.decide({ entry: 'decision', ...yes })) throw new Refusal('not written');
        await start(
          {
            ...{ ...pull, title, url, body, pull: { title, body } },
            ...{ onto: { branch, head: commit }, press: { account, notPrivate: false, times: 1 } },
          },
          listed,
        );
      }),

    updatedOf(pull) {
      const run = kept.runs.find((one) => isSameIssue(one, pull));
      const one = (run && updateOf(run)) ?? kept.updated?.find((each) => isSameIssue(each, pull));
      return one && without(without(one, 'repository'), 'number');
    },

    answer: ({ run: id, question, text }) =>
      inTurn(async () => {
        const run = asked(id);
        const isAsked = run.question?.id === question && !run.trouble && !run.stopped;
        if (isActive(id) || !run.question || !isAsked) throw new Refusal('moved on');
        refuseStart(run.repository, 'short');
        const owed = answerWords(run.question.question, text);
        const names = namesOf(run);
        await change(run, { question: undefined, owed, told: false, names });
        goOn(id);
      }),

    ask: ({ run: id, text }) =>
      inTurn(async () => {
        const run = asked(id);
        // The same press, twice.
        if (isActive(id) && run.at === 'asked' && run.asked?.at(-1)?.text === text) return;
        if (isActive(id) || !canAsk(run)) throw new Refusal('moved on');
        refuseStart(run.repository, 'short');
        const steps = askedSteps(run);
        await change(run, {
          ...afresh(run, 'asked'),
          ...{ steps, asked: [...(run.asked ?? []), { text }], names: namesOf(run) },
          // In one writing, so that what they had read is never lost.
          before: [workOf(run), ...(run.before ?? []).slice(0, 1)],
          ...{ unsent: undefined, wentBack: undefined, answer: undefined, press: undefined },
          ...{ review: undefined, accepted: undefined, pull: undefined, out: undefined },
          // What that review put right is still not in the words on a conflict.
          solved: solvedOf(run),
        });
        liveOf(id).steps = steps.map((step) => ({ ...step }));
        goOn(id);
      }),

    back: ({ run: id }) =>
      inTurn(async () => {
        const run = asked(id);
        const wentBack = backOf(run);
        const [read, ...others] = run.before ?? [];
        if (!wentBack || !read) throw new Refusal('moved on');
        const isMoved = wentBack === 'on the new base';
        if (isMoved) refuseStart(run.repository, 'short');
        const at = lastWanted(run.asked);
        const before = run.asked?.slice(0, at) ?? [];
        // Those after it, for which nothing was done, go away with it.
        const cut = run.asked?.slice(at).map(({ text }) => text) ?? [];
        const written = [run.hint, run.unsent].filter((one) => one !== undefined);
        const words = [...cut, ...written];
        // The files here are of another base: its own are to be put back, whatever GitHub says.
        const steps = isMoved
          ? read.steps.map((step) =>
              OF_BASE.includes(step.what)
                ? ({ what: step.what, is: step.what === 'base' ? 'stopped' : 'waiting' } as const)
                : step,
            )
          : read.steps;
        await change(run, {
          ...restored(read, others),
          ...{ steps, wentBack, unsent: words.join('\n\n') },
          ...{ asked: before.length > 0 ? before : undefined },
          ...(isMoved && { at: 'base' }),
        });
        waiting = waiting.filter((one) => one !== id);
        liveOf(id).steps = steps.map((step) => ({ ...step }));
        liveOf(id).printed = '';
        clean();
        if (isMoved) goOn(id);
      }),

    keep: ({ run: id, at, text }) =>
      inTurn(async () => {
        const run = runOf(id);
        // What was written before a press can come after it.
        if (!run || !canAsk(run) || (run.asked?.length ?? 0) !== at) return;
        await change(run, { unsent: text.trim() === '' ? undefined : text });
      }),

    hint: ({ run: id, text }) =>
      inTurn(async () => {
        const run = runOf(id);
        // What was written before a press can come after it.
        if (!run?.trouble || isActive(id) || !takesHint(run.trouble)) return;
        await change(run, { hint: text.trim() === '' ? undefined : text });
      }),

    async pause({ run: id }) {
      if (drive?.id === id) drive.stop.abort();
      if (!waiting.includes(id)) return;
      waiting = waiting.filter((one) => one !== id);
      await inTurn(() => change(asked(id), { trouble: { why: 'paused' } }));
    },

    async stop({ run: id }) {
      const run = asked(id);
      if (run.stopped) return;
      // It has no issue that goes back to triage: it is paused, or thrown away.
      if (run.onto) throw new Refusal('moved on');
      // At once: another work can have the turn for as long as GitHub takes to answer.
      sending.halt(id);
      try {
        await inTurn(() => {
          // A yes, or its pull request, can have come before its turn.
          const now = asked(id);
          if (now.out?.opened) throw new Refusal('moved on');
          return change(now, { stopped: 'leaving' });
        });
      } finally {
        // It ends also when the disk refuses it: then it is a pause.
        waiting = waiting.filter((one) => one !== id);
        if (drive?.id === id) drive.stop.abort();
      }
      await leave(run).catch(() => void untilDone(() => leave(run)));
    },

    again: ({ run: id, hint = '' }) =>
      inTurn(async () => {
        const run = asked(id);
        if (isActive(id)) return;
        const { trouble, stopped } = run;
        if (stopped || (trouble ? !canGoOn(trouble) : !isGoing(run))) {
          throw new Refusal('moved on');
        }
        refuseStart(run.repository, 'short');
        await change(run, resumed(run, hint));
        clean();
        goOn(id);
      }),

    accept: ({ run: id }) =>
      inTurn(async () => {
        const run = asked(id);
        if (isActive(id)) return;
        if (run.stopped || run.trouble?.why !== 'serious') throw new Refusal('moved on');
        refuseStart(run.repository, 'short');
        await change(run, { trouble: undefined, accepted: true, missed: 0, cut: undefined });
        goOn(id);
      }),

    throwAway: ({ run: id }) =>
      inTurn(async () => {
        const run = runOf(id);
        // The same press, twice.
        if (!run) return;
        // Of one that was stopped GitHub can never say what the last request did.
        const isGoingOut = run.out?.yes !== undefined && !run.stopped;
        if (isActive(id) || isGoingOut || run.out?.opened) {
          throw new Refusal('moved on');
        }
        // It comes back only when the person puts it in what comes next. A stopped one went already.
        if (run.stopped !== 'kept' && !run.onto) await next.toTriage(run);
        await takeOut(run);
        clean();
      }),

    send: sending.send,

    changes: ({ run, since = false }) =>
      since ? (asked(run).asked?.at(-1)?.files ?? []) : asked(run).files,

    drop(repository) {
      if (drive && runOf(drive.id)?.repository === repository) drive.stop.abort();
    },

    close() {
      closed = true;
      // Written as interrupted now, so that its time is known: one that is killed is not.
      const active = [...(drive ? [drive.id] : []), ...waiting];
      for (const id of active) void interrupt(id).catch(() => undefined);
      sending.close();
      drive?.stop.abort();
    },
  };
}

function troubleOf({ how, until }: Turned): RunTrouble {
  if (how === 'limit') return { why: 'limit', ...(until === undefined ? {} : { until }) };
  // Nobody has stopped it: its container was taken away.
  if (how === 'done' || how === 'stopped') return { why: 'unexpected' };
  return { why: how };
}
