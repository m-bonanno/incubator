import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  canGoOn,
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
  type RunStep,
  type RunTrouble,
  type Size,
  type State,
  type Trial,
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
import { NO_RUN, type KeptRun, type KeptRuns } from './run-file.ts';
import type { Sessions, Turned } from './sessions.ts';
import type { Held, IssueBox } from './trial-box.ts';
import type { WholeFile } from './whole-file.ts';
import { without } from './without.ts';

/** The person's yes to the start of an issue, in the journal. */
export const START_ISSUE = 'start issue';

interface OfRun {
  readonly run: string;
}

/** The one issue that Claude does. */
export interface Runs {
  state(): Pick<State, 'run' | 'unreadableRun'>;
  /** Whether something of it goes on now. */
  isAtWork(): boolean;
  /** It answers once it has begun: how it goes is in `state`. */
  readonly begin: (issue: IssueRef) => Promise<void>;
  readonly answer: (
    what: OfRun & { readonly question: string; readonly text: string },
  ) => Promise<void>;
  /** Ends its processes, and keeps what was done. */
  readonly stop: (what: OfRun) => Promise<void>;
  /** Goes on from where it stopped. */
  readonly again: (what: OfRun) => Promise<void>;
  readonly throwAway: (what: OfRun) => Promise<void>;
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
  readonly stop: AbortController;
  /** Claude's place is another session's. */
  waits: boolean;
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
  readonly next: Pick<Next, 'state' | 'toStart' | 'toTriage'>;
  readonly journal: Pick<Journal, 'state' | 'onUsable'>;
  readonly acts: Pick<Acts, 'decide'>;
  readonly sessions: Pick<Sessions, 'environment' | 'turn' | 'end' | 'forget' | 'sweep'>;
  readonly box: IssueBox;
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

  let kept = NO_RUN;
  let unreadable: string | undefined;
  let steps: Live<RunStep>[] = [];
  let drive: Drive | undefined;
  let closed = false;
  /** What the red checks printed, for Claude. It is never on the disk. */
  let printed = '';
  const cleaning = new Set<string>();

  // Functions, so that each wait is followed by a fresh look.
  const isClosed = () => closed;
  const isStopped = (now: Drive) => now.stop.signal.aborted;

  async function load(): Promise<void> {
    const read = await file.read();
    unreadable = read.readable ? undefined : read.path;
    kept = read.readable ? read.content : NO_RUN;
    // What ran has ended with the program that ran it.
    steps = (kept.run?.steps ?? []).map((step) => ({
      ...step,
      is: step.is === 'running' ? 'stopped' : step.is,
    }));
  }
  await load();

  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(act: () => Promise<T>): Promise<T> {
    const done = last.then(act);
    last = done.catch(() => undefined);
    return done;
  }

  /** What is not written has not happened, for the person. */
  async function save(change: KeptRuns): Promise<void> {
    try {
      await file.write(change);
    } catch (error) {
      const { code = 'no code' } = error as NodeJS.ErrnoException;
      console.error(`An issue that Claude does was not written: ${code}`);
      throw new Refusal('not saved');
    }
    kept = change;
  }

  /** What was done is not lost when the disk refuses it. */
  const note = (patch: Patch): Promise<void> =>
    inTurn(async () => {
      if (!kept.run) return;
      const bare = steps.map((step) => without(shownStep(step), 'printed'));
      const change = { ...kept, run: { ...patched(kept.run, patch), steps: bare } };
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

  // Not while another engine leads: what is there can be its own.
  journal.onUsable(() => {
    // What is at work is its own, and is not on the disk yet.
    void inTurn(() => (drive ? Promise.resolve() : load())).then(() => {
      if (kept.run) void sessions.sweep();
      clean();
      void untilDone(async () => {
        for (const id of await box.left()) {
          if (id !== kept.run?.id && !cleaning.has(id)) await box.takeAway(id);
        }
      });
    });
  });

  const stepOf = (what: RunStep['what'], name?: string): Live<RunStep> => {
    const step = steps.find((one) => one.what === what && one.name === name);
    if (!step) throw new Error(`No step: ${what}`);
    return step;
  };

  /** Runs these checks one after the other, and gives those that are not green. */
  async function check(what: 'before' | 'after', run: KeptRun, { signal }: AbortController) {
    const names: string[] = [];
    const parts: string[] = [];
    for (const name of run.checks) {
      const step = stepOf(what, name);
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
    steps = stepsOf(run.checks);
    const base = repositoryOf(repository)?.profile.choices.base ?? run.base;
    await box.takeAway(id);
    let commit: string | undefined;
    await perform(stepOf('copy'), { signal }, async () => {
      const held = await copyBase({
        ...{ gh, box, id, repository, base, signal },
        onCommit: (one) => (commit = one),
      });
      if (held.is === 'green') await box.keep(id);
      return held;
    });
    if (isStopped(now)) return {};
    const begun = { base, commit };
    const packages = await perform(stepOf('packages'), { signal }, () => box.packages(id, signal));
    if (isStopped(now)) return begun;
    if (packages !== 'green') return { ...begun, trouble: { why: 'no packages' } };
    const { names } = await check('before', run, stop);
    // Those that did not run have said nothing: all of them run again.
    if (isStopped(now)) return begun;
    if (names.length > 0) return { ...begun, trouble: { why: 'not green before', names } };
    return { ...begun, at: 'test', owed: commandOf(run.number, 'test'), told: false };
  }

  /** What the work rests on can go away while it goes on. */
  function missing({ repository }: KeptRun): RunTrouble | undefined {
    const one = repositoryOf(repository);
    if (!one) return { why: 'not listed' };
    return isToConfirm(one) ? { why: 'to confirm' } : undefined;
  }

  /** Says to Claude what is owed, and waits for the end of its turn. */
  async function claude(run: KeptRun, now: Drive, what: 'test' | 'change'): Promise<Patch> {
    const { id, repository, number, filled, begun, owed = '' } = run;
    const { signal } = now.stop;
    const thing = { repository, session: id };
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
      text: printed === '' ? words : `${words}\n\n${printedWords(printed)}`,
      material: () => Promise.resolve(''),
      ...(filled ? {} : { files: () => Promise.resolve({ issue: id, plan }) }),
      ...(filled && !begun ? { isNew: true } : {}),
      isMeant: () => !signal.aborted && !missing(run),
      onWork: () => {
        now.waits = false;
        working.resolve(undefined);
      },
      onFilled: () => note({ filled: true }),
      onReady: () => note({ begun: true, told: true }),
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

    const step = stepOf(what);
    let turned: Turned = { how: 'unexpected' };
    await perform(step, { signal, adds: true }, async () => {
      turned = await turn;
      const isDone = turned.how === 'done' && !gaveUp;
      return { is: isDone ? 'green' : 'stopped', printed: '' };
    });
    printed = '';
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
    printed = said;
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
        const step = stepOf('after', name);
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

    const is = await perform(stepOf('fails'), { signal }, async () => {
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
    if (kept.run) await box.end(kept.run.id).catch(() => undefined);
    for (;;) {
      const { run } = kept;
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
        const isCopy = stepOf('copy').is !== 'green';
        const why = isCopy ? 'not copied' : 'unexpected';
        patch = { trouble: isKnown ? error.trouble : { why } };
      }
      // The program is closing: what is not known to have ended is done again.
      if (isClosed()) return;
      if (isStopped(now) && !patch.trouble) patch = { ...patch, trouble: { why: 'stopped' } };
      if (patch.trouble && !patch.files) patch = { ...(await seen(kept.run ?? run)), ...patch };
      if (isClosed()) return;
      await note(patch);
    }
  }

  function goOn(): void {
    const now: Drive = { stop: new AbortController(), waits: false };
    drive = now;
    void work(now).finally(() => (drive = undefined));
  }

  function refuseStart(repository: number, size: Size, run?: KeptRun | null): void {
    const why = whyNotStart({
      size,
      repository: repositoryOf(repository),
      ...(run ? { run } : {}),
      trial: options.trial(),
      journal: journal.state(),
      environment: sessions.environment(),
    });
    if (why) throw new Refusal(why);
  }

  function shown(id: string): KeptRun {
    if (kept.run?.id !== id) throw new Refusal('moved on');
    return kept.run;
  }
  const change = (run: KeptRun, patch: Patch) => save({ ...kept, run: patched(run, patch) });

  function nowOf(run: KeptRun): RunNow {
    if (drive) {
      if (isStopped(drive)) return { is: 'stopping' };
      return { is: drive.waits ? 'waiting' : 'at work' };
    }
    if (run.trouble) return { is: 'held', trouble: run.trouble };
    if (run.question) return { is: 'question', question: run.question };
    if (run.at === 'ready') return { is: 'ready' };
    // Its file says that it goes on, and nothing does.
    return { is: 'held', trouble: { why: 'interrupted' } };
  }

  return {
    state() {
      const { run } = kept;
      const path = unreadable === undefined ? {} : { unreadableRun: unreadable };
      if (!run) return path;
      const { id, repository, number, title, url, name, base, commit } = run;
      return {
        ...path,
        run: {
          ...{ id, repository, number, title, url, name, base },
          ...(commit === undefined ? {} : { commit }),
          steps: steps.map(shownStep),
          again: run.missed > 0 && run.at !== 'ready',
          files: run.files.map((one) => without(one, 'lines')),
          now: nowOf(run),
        },
      };
    },

    isAtWork: () => drive !== undefined,

    begin: ({ repository, number }) =>
      inTurn(async () => {
        const issue = { repository, number };
        // The same press, twice.
        if (kept.run && isSameIssue(kept.run, issue)) return;
        if (unreadable !== undefined) throw new Refusal('unreadable');
        const known = next.state().next.find((one) => isSameIssue(one, issue));
        refuseStart(repository, known?.size ?? 'short', kept.run);
        const one = await next.toStart(repositories.idsOf(repository), number);
        // Something can have changed while GitHub answered.
        refuseStart(repository, one.size);
        const listed = repositoryOf(repository);
        if (!listed?.ownChecks) throw new Refusal('not listed');
        const { title, url, body, size } = one;
        const text = createHash('sha256')
          .update(JSON.stringify([title, body]))
          .digest('hex');
        const on = { repository, what: 'issue', id: number } as const;
        const yes = { decision: randomUUID(), kind: START_ISSUE, on, size, text };
        if (!acts.decide({ entry: 'decision', ...yes })) throw new Refusal('not written');
        const first = stepsOf(listed.ownChecks);
        await save({
          ...kept,
          run: {
            ...{ id: randomUUID(), repository, number, title, url, body },
            ...{ name: listed.name, base: listed.profile.choices.base },
            ...{ checks: listed.ownChecks, at: 'before', steps: first, files: [] },
            ...{ filled: false, begun: false, told: false, missed: 0 },
          },
        });
        steps = first;
        goOn();
      }),

    answer: ({ run: id, question, text }) =>
      inTurn(async () => {
        const run = shown(id);
        if (drive || run.trouble || run.question?.id !== question) throw new Refusal('moved on');
        refuseStart(run.repository, 'short');
        const owed = answerWords(run.question.question, text);
        await change(run, { question: undefined, owed, told: false });
        goOn();
      }),

    stop({ run }) {
      if (kept.run?.id === run) drive?.stop.abort();
      return Promise.resolve();
    },

    again: ({ run: id }) =>
      inTurn(async () => {
        const run = shown(id);
        if (drive) return;
        const { trouble } = run;
        if ((trouble && !canGoOn(trouble)) || (!trouble && !isGoing(run))) {
          throw new Refusal('moved on');
        }
        refuseStart(run.repository, 'short');
        const undo = trouble?.why === 'protected' ? { owed: undoWords(trouble.files) } : {};
        await change(run, { ...undo, trouble: undefined, missed: 0 });
        goOn();
      }),

    throwAway: ({ run: id }) =>
      inTurn(async () => {
        if (!kept.run) return;
        const run = shown(id);
        if (drive) throw new Refusal('moved on');
        // It comes back only when the person puts it in what comes next.
        await next.toTriage(run);
        const gone = [...kept.gone, { id, repository: run.repository }];
        await save({ ...kept, run: null, gone });
        steps = [];
        clean();
      }),

    changes: ({ run }) => shown(run).files,

    drop(repository) {
      if (kept.run?.repository === repository) drive?.stop.abort();
    },

    close() {
      closed = true;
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
