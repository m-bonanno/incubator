import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  canGoOn,
  isHidden,
  isProtected,
  isSameIssue,
  isTestCheck,
  isTestFile,
  isTooLarge,
  isToConfirm,
  whyNotStart,
  type Asked,
  type ChangedFile,
  type GaveUp,
  type IssueRef,
  type Missed,
  type RunNow,
  type RunState,
  type RunStep,
  type RunTrouble,
  type Size,
  type StartFrom,
  type State,
  type Trial,
  type WhatItRestsOn,
  type WhyNotGoOn,
} from '@monster-oven/core';
import type { Acts } from './acts.ts';
import { copyBase, Trouble } from './base-copy.ts';
import type { Gh } from './gh.ts';
import type { Journal } from './journal.ts';
import { perform, shownStep, type Live } from './live-step.ts';
import type { Next } from './next.ts';
import {
  answerWords,
  commandOf,
  GO_ON,
  interruptedWords,
  missedWords,
  planName,
  planOf,
  printedWords,
  RUN_MODEL,
  RUN_SKILL,
  undoWords,
} from './plan.ts';
import { Refusal, type Repositories } from './repositories.ts';
import { createRunSending, notSent, type RunSending } from './run-sending.ts';
import { NO_RUNS, type KeptRun, type KeptRuns } from './run-file.ts';
import type { Sessions, Turned } from './sessions.ts';
import type { Sendings } from './sending.ts';
import type { Held, IssueBox } from './trial-box.ts';
import type { WholeFile } from './whole-file.ts';
import { without } from './without.ts';

/** The person's yes to the start of an issue, in the journal. */
export const START_ISSUE = 'start issue';

interface OfRun {
  readonly run: string;
}

/** The issues that Claude does: one at a time is at work. */
export interface Runs {
  state(): Pick<State, 'runs' | 'unreadableRun'>;
  /** Whether one of them goes on now. */
  isAtWork(): boolean;
  /** It answers once it has begun: how it goes is in `state`. */
  readonly begin: (issue: IssueRef & { readonly from?: StartFrom }) => Promise<void>;
  readonly answer: (
    what: OfRun & { readonly question: string; readonly text: string },
  ) => Promise<void>;
  /** Ends its processes and leaves the place to the others. What was done is kept. */
  readonly pause: (what: OfRun) => Promise<void>;
  /** The same, and its issue goes back to triage. */
  readonly stop: (what: OfRun) => Promise<void>;
  /** Goes on from where it was, as soon as there is a place. */
  readonly again: (what: OfRun) => Promise<void>;
  /** The one way in which what was done is deleted, with a new beginning. */
  readonly throwAway: (what: OfRun) => Promise<void>;
  /** Opens its pull request. `notPrivate`: the person has seen what was found, and says that. */
  readonly send: RunSending['send'];
  /** What changed, with its lines. */
  changes(what: OfRun): readonly ChangedFile[];
  /** The repository was taken off. */
  drop(repository: number): void;
  close(): void;
}

/** Longer than that of an interview: Claude writes, and runs the checks itself. */
const TURN_MS = 30 * 60_000;
const AGAIN_MS = 5_000;

type Patch = { readonly [Key in keyof KeptRun]?: KeptRun[Key] | undefined };
/** With `undefined` a field goes away. */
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
}

const stepsOf = (checks: readonly string[]): Live<RunStep>[] => [
  { what: 'copy', is: 'waiting' },
  { what: 'packages', is: 'waiting' },
  ...checks.map((name) => ({ what: 'before', name, is: 'waiting' }) as const),
  { what: 'test', is: 'waiting' },
  { what: 'fails', is: 'waiting' },
  { what: 'change', is: 'waiting' },
  ...checks.map((name) => ({ what: 'after', name, is: 'waiting' }) as const),
];

export async function createRuns(options: {
  readonly file: WholeFile<KeptRuns>;
  readonly gh: Pick<Gh, 'ask' | 'fetch'>;
  readonly repositories: Pick<Repositories, 'state' | 'idsOf'>;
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
  const isClosed = () => closed;
  const isStopped = (now: Drive) => now.stop.signal.aborted;

  async function load(): Promise<void> {
    const read = await file.read();
    unreadable = read.readable ? undefined : read.path;
    kept = read.readable ? read.content : NO_RUNS;
    shown = new Map(
      kept.runs.map(({ id, steps }) => {
        // What ran has ended with the program that ran it.
        const ended = steps.map((step) => ({
          ...step,
          is: step.is === 'running' ? ('stopped' as const) : step.is,
        }));
        return [id, { steps: ended, printed: '' }];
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
  const withRun = (id: string, patch: Patch): KeptRuns => ({
    ...kept,
    runs: kept.runs.map((run) => (run.id === id ? patched(run, patch) : run)),
  });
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
      const steps = liveOf(id).steps.map((step) => without(shownStep(step), 'printed'));
      const change = withRun(id, { ...patch, steps });
      await save(change).catch(() => (kept = change));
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
  const takeOut = (run: KeptRun) =>
    save({
      ...kept,
      runs: kept.runs.filter((one) => one !== run),
      gone: [...kept.gone, { id: run.id, repository: run.repository }],
    });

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
      change: ({ id }, patch) => save(withRun(id, patch)),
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
          await sessions.forgetLost(id);
          await box.takeAway(id);
        }
      });
    });
  });

  const stepOf = (id: string, what: RunStep['what'], name?: string): Live<RunStep> => {
    const step = liveOf(id).steps.find((one) => one.what === what && one.name === name);
    if (!step) throw new Error(`No step: ${what}`);
    return step;
  };

  /** Runs these checks one after the other, and gives those that are not green. */
  async function check(what: 'before' | 'after', run: KeptRun, { signal }: AbortController) {
    const names: string[] = [];
    const parts: string[] = [];
    for (const name of run.checks) {
      const step = stepOf(run.id, what, name);
      const is = await perform(step, { signal }, () => box.check(run.id, name, signal));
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
    liveOf(id).steps = stepsOf(checks);
    await box.takeAway(id);
    let commit: string | undefined;
    await perform(stepOf(id, 'copy'), { signal }, async () => {
      const held = await copyBase({
        ...{ gh, box, id, repository, base, signal },
        onCommit: (one) => (commit = one),
      });
      if (held.is === 'green') await box.keep(id, 'files');
      return held;
    });
    if (isStopped(now)) return {};
    const begun = { base, commit, checks };
    const packages = await perform(stepOf(id, 'packages'), { signal }, async () => {
      const held = await box.packages(id, signal);
      if (held.is === 'green') await box.keep(id, 'packages');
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
  async function claude(run: KeptRun, now: Drive, what: 'test' | 'change'): Promise<Patch> {
    const { id, repository, number, filled, begun, owed = '' } = run;
    const { signal } = now.stop;
    const thing = { repository, session: id };
    const live = liveOf(id);
    let asked: Asked | undefined;
    let gaveUp: GaveUp | undefined;
    const words = run.told ? interruptedWords(owed) : owed;
    const plan = {
      name: planName(number),
      text: planOf({ ...run, tests: run.checks.filter(isTestCheck) }),
    };

    now.waits = true;
    const working = Promise.withResolvers<undefined>();
    const stopped = Promise.withResolvers<Turned>();
    const turn = sessions.turn({
      ...{ ...thing, does: 'issue', model: RUN_MODEL, skill: RUN_SKILL, limitMs: TURN_MS },
      text: live.printed === '' ? words : `${words}\n\n${printedWords(live.printed)}`,
      material: () => Promise.resolve(''),
      ...(filled ? {} : { files: () => Promise.resolve({ issue: id, plan }) }),
      ...(filled && !begun ? { isNew: true } : {}),
      isMeant: () => !signal.aborted && !missing(run),
      onWork: () => {
        now.waits = false;
        working.resolve(undefined);
      },
      onFilled: () => note(id, { filled: true }),
      onReady: () => note(id, { begun: true, told: true, isOld: true }),
      onSaid: (said) => {
        if (said.is === 'asked') asked ??= said.asked;
        if (said.is === 'gave up') gaveUp ??= said.gaveUp;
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
    await perform(step, { signal, adds: true }, async () => {
      turned = await turn;
      const isDone = turned.how === 'done' && !gaveUp;
      return { is: isDone ? 'green' : 'stopped', printed: '' };
    });
    live.printed = '';
    const said = { owed: undefined, told: false };
    // What it gave is good, however its turn ended.
    if (gaveUp) return { ...said, owed: GO_ON, trouble: { why: 'gave up', gaveUp } };
    if (asked) {
      if (!signal.aborted) step.is = 'waiting';
      return { ...said, question: { ...asked, id: randomUUID() } };
    }
    if (turned.how === 'done') {
      await sessions.end(thing);
      return said;
    }
    if (signal.aborted) return {};
    if (turned.how === 'no session' && begun) {
      // What it was told is lost with it, but not what it did.
      const command = commandOf(number, what);
      const all = owed.startsWith(command) ? owed : `${command}\n\n${owed}`;
      return { begun: false, told: false, owed: all };
    }
    return { trouble: missing(run) ?? troubleOf(turned) };
  }

  /** What was not good goes back to Claude once. The second time the person sees it. */
  function missed(run: KeptRun, of: Missed, names: readonly string[], said = ''): Patch {
    liveOf(run.id).printed = said;
    const again = { owed: missedWords(of, names), told: false };
    return run.missed === 0
      ? { ...again, missed: 1 }
      : { ...again, trouble: { why: 'failed twice', of } };
  }

  /** Looks at what Claude did, and tries it on the copy that Claude does not reach. */
  async function look(run: KeptRun, { stop }: Drive, what: 'test' | 'change'): Promise<Patch> {
    const { signal } = stop;
    const { id, tests } = run;
    const { tree, files } = await box.read(id, id, tests);
    const names = (ones: readonly ChangedFile[]) => ones.map(({ path }) => path);
    const untouchable = names(files.filter(isProtected));
    if (untouchable.length > 0) {
      return { files, trouble: { why: 'protected', files: untouchable } };
    }
    const hidden = names(files.filter(isHidden));
    if (hidden.length > 0) return { files, trouble: { why: 'not text', files: hidden } };
    if (isTooLarge(files)) return { files, trouble: { why: 'change too large' } };
    if (files.length === 0 || tree === tests) {
      return { files, ...missed(run, 'nothing changed', []) };
    }
    if (what === 'test') {
      const others = files.filter(({ path, is }) => is === 'deleted' || !isTestFile(path));
      if (others.length > 0) return { files, ...missed(run, 'not only tests', names(others)) };
    }
    await box.put(id, tree);

    if (what === 'change') {
      for (const name of run.checks) {
        const step = stepOf(id, 'after', name);
        step.is = 'waiting';
        delete step.ms;
        delete step.printed;
      }
      const red = await check('after', run, stop);
      if (signal.aborted) return { files };
      if (red.names.length > 0) {
        return { files, ...missed(run, 'checks red', red.names, red.printed) };
      }
      return { files, tree, at: 'ready' };
    }

    const is = await perform(stepOf(id, 'fails'), { signal }, async () => {
      let other: Held['is'] = 'red';
      for (const name of run.checks.filter(isTestCheck)) {
        const held = await box.check(id, name, signal);
        if (held.is === 'red' || held.is === 'stopped') return { is: 'green', printed: '' };
        if (held.is !== 'green') other = held.is;
      }
      return { is: other, printed: '' };
    });
    if (signal.aborted) return { files };
    if (is === 'too long') return { files, trouble: { why: 'too long' } };
    if (is === 'unclear') return { files, trouble: { why: 'unexpected' } };
    if (is !== 'green') return { files, ...missed(run, 'test passes', []) };
    const command = commandOf(run.number, 'change');
    return { files, tests: tree, at: 'change', missed: 0, owed: command, told: false };
  }

  /** What is there when it stops, for the person to see. */
  async function seen({ id, repository, filled, tests }: KeptRun): Promise<Patch> {
    if (!filled) return {};
    try {
      await sessions.end({ repository, session: id });
      await box.end(id);
      return { files: (await box.read(id, id, tests)).files };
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
    return before(run, now);
  }

  const isGoing = (run: KeptRun) => !run.trouble && !run.question && run.at !== 'ready';

  async function work(now: Drive): Promise<void> {
    // What a program that was killed asked for can be still there, and has the same name.
    const { id } = now;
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
      if (late) patch = { files: patch.files, trouble: late };
      if ((patch.trouble ?? patch.question) && !patch.files) {
        patch = { ...(await seen(runOf(id) ?? run)), ...patch };
      }
      if (isClosed()) return;
      await note(id, patch.files ? { ...patch, isOld: undefined } : patch);
    }
  }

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

  function asked(id: string): KeptRun {
    const run = runOf(id);
    if (!run) throw new Refusal('moved on');
    return run;
  }
  const change = ({ id }: KeptRun, patch: Patch) => save(withRun(id, patch));

  /** What its person wants back: more attempts, and its files as they have to be. */
  const resumed = ({ trouble }: KeptRun): Patch => ({
    ...(trouble?.why === 'protected' || trouble?.why === 'not text'
      ? { owed: undoWords(trouble.files) }
      : {}),
    ...{ trouble: undefined, missed: 0 },
  });

  function whyNotGoOn(run: KeptRun): WhyNotGoOn | undefined {
    const { trouble } = run;
    // That one is looked at anew: it can be as it was again.
    if (trouble && trouble.why !== 'other now' && !canGoOn(trouble)) return 'trouble';
    return otherThan(run);
  }

  function nowOf(run: KeptRun): RunNow {
    if (drive?.id === run.id) {
      if (isStopped(drive)) return { is: run.stopped ? 'stopping' : 'pausing' };
      return { is: drive.waits ? 'waiting' : 'at work' };
    }
    if (waiting.includes(run.id)) return { is: 'waiting' };
    const now = run.stopped ? undefined : sending.nowOf(run);
    if (now) return now;
    if (run.stopped) {
      const cannot = whyNotGoOn(run);
      return { is: 'stopped', ...(cannot && { cannot }) };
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

  const stateOf = (run: KeptRun): RunState => {
    const { id, repository, number, title, url, name, base, commit } = run;
    return {
      ...{ id, repository, number, title, url, name, base },
      ...(commit === undefined ? {} : { commit }),
      steps: liveOf(id).steps.map(shownStep),
      again: run.missed > 0 && run.at !== 'ready',
      files: run.files.map((one) => without(one, 'lines')),
      ...sending.outOf(run),
      ...(run.isOld && { isOld: true as const }),
      now: nowOf(run),
    };
  };
  const states = () => kept.runs.map(stateOf);

  return {
    state: () => ({
      runs: states(),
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
        // Its stop is not at its end yet.
        if (there?.stopped === 'leaving') throw new Refusal('moved on');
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
          goOn(there.id);
          return;
        }
        const id = randomUUID();
        const steps = stepsOf(listed.ownChecks);
        const first: KeptRun = {
          ...{ id, repository, number, title, url, body },
          ...{ name: listed.name, base: listed.profile.choices.base },
          ...{ checks: listed.ownChecks, at: 'before', steps, files: [] },
          ...{ filled: false, begun: false, told: false, missed: 0 },
        };
        // In one writing: there is never an issue with two works, or with none.
        await save({
          ...kept,
          runs: [...kept.runs.filter((other) => other !== there), first],
          gone: [...kept.gone, ...(there ? [{ id: there.id, repository }] : [])],
        });
        shown = new Map(shown).set(id, { steps, printed: '' });
        goOn(id);
        clean();
      }),

    answer: ({ run: id, question, text }) =>
      inTurn(async () => {
        const run = asked(id);
        const isAsked = run.question?.id === question && !run.trouble && !run.stopped;
        if (isActive(id) || !run.question || !isAsked) throw new Refusal('moved on');
        refuseStart(run.repository, 'short');
        const owed = answerWords(run.question.question, text);
        await change(run, { question: undefined, owed, told: false });
        goOn(id);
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
      try {
        await inTurn(() => {
          // A yes, or its pull request, can have come before its turn.
          const now = asked(id);
          if (now.out?.opened) throw new Refusal('moved on');
          return change(now, { ...notSent(now), stopped: 'leaving' });
        });
      } finally {
        // It ends also when the disk refuses it: then it is a pause.
        waiting = waiting.filter((one) => one !== id);
        if (drive?.id === id) drive.stop.abort();
      }
      await leave(run).catch(() => void untilDone(() => leave(run)));
    },

    again: ({ run: id }) =>
      inTurn(async () => {
        const run = asked(id);
        if (isActive(id)) return;
        const { trouble, stopped } = run;
        if (stopped || (trouble ? !canGoOn(trouble) : !isGoing(run))) {
          throw new Refusal('moved on');
        }
        refuseStart(run.repository, 'short');
        await change(run, resumed(run));
        goOn(id);
      }),

    throwAway: ({ run: id }) =>
      inTurn(async () => {
        const run = runOf(id);
        // The same press, twice.
        if (!run) return;
        if (isActive(id) || run.out?.yes !== undefined || run.out?.opened) {
          throw new Refusal('moved on');
        }
        // It comes back only when the person puts it in what comes next. A stopped one went already.
        if (run.stopped !== 'kept') await next.toTriage(run);
        await takeOut(run);
        clean();
      }),

    send: sending.send,

    changes: ({ run }) => asked(run).files,

    drop(repository) {
      if (drive && runOf(drive.id)?.repository === repository) drive.stop.abort();
    },

    close() {
      closed = true;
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
