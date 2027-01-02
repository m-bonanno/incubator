import type { Closed, Ended, FromLead, Id, Language, Thing } from '@monster-oven/core';
import type { ActKind, Acts } from './acts.ts';
import type { Box, Boxed, Files, Led } from './box.ts';

export interface Turn {
  /** GitHub's number of the repository that the session reads. */
  readonly repository: number;
  readonly session: string;
  /** An interview, when it is not said. */
  readonly does?: 'issue' | 'review' | 'text' | 'why';
  readonly model: string;
  readonly skill: string;
  /** What is said to Claude. */
  readonly text: string;
  /** The files of the repository, for a session that begins. One that goes on has them already. */
  readonly files?: () => Promise<Files>;
  /** They are there: from now on what the session does to them is not to be lost. */
  readonly onFilled?: () => Promise<void>;
  /** When its files are there but nothing was said to it yet. */
  readonly isNew?: boolean;
  /** Read anew each time that its container starts. */
  readonly material: () => Promise<string>;
  /** Asked when its place is free and when its files are there: it can have waited for long. */
  readonly isMeant?: () => boolean;
  /** From now on it is at work. */
  readonly onWork?: () => void;
  /** Claude is ready: once this is done the text is said. */
  readonly onReady?: () => Promise<void>;
  /** Of the turn. */
  readonly limitMs?: number;
  readonly onSaid?: (said: FromLead) => void;
}

export interface Turned {
  readonly how: Ended | 'no skill' | 'not ready' | 'not written' | 'not filled';
  readonly until?: number;
}

export interface Sessions {
  environment(): Closed;
  /** Ends what a program that was killed has left. */
  sweep(): Promise<void>;
  /** The same for the window of a sign-in, which this program had opened. */
  endSignIn(): Promise<void>;
  /** Looks at what is there on the computer, once no session is at work. */
  readonly look: () => Promise<void>;
  /** Makes the closed environment. It answers at once: how it goes is in `environment`. */
  readonly prepare: () => void;
  readonly signIn: () => void;
  /** One turn of a session, from what is said to Claude to the end of its work. */
  turn(turn: Turn): Promise<Turned>;
  /** Ends its processes. It can be taken up again. */
  end(thing: Pick<Boxed, 'repository' | 'session'>): Promise<void>;
  /** Ends it and deletes what it kept. */
  forget(thing: Pick<Boxed, 'repository' | 'session'>): Promise<void>;
  /** The same for all that begin so, when no file tells of them any more. */
  forgetLost(begins: string): Promise<void>;
  /** No container can be reached after it, or after what others still have to clear. */
  stop(cleared?: Promise<void>): void;
}

interface StartInput extends Omit<Turn, 'material'> {
  readonly material: string;
  readonly onLed: (led: Live) => void;
}
type StopInput = Pick<Boxed, 'repository' | 'session'>;

export interface SessionKinds {
  readonly start: ActKind<StartInput>;
  readonly stop: ActKind<StopInput>;
}

interface Live {
  readonly repository: number;
  readonly led: Led;
  /** What it says goes here: it changes at each turn. */
  hear: (said: FromLead) => void;
  isOver: boolean;
}

const MINUTE = 60_000;
export const LIMITS = {
  /** From the container to Claude Code that answers. */
  readyMs: 2 * MINUTE,
  turnMs: 15 * MINUTE,
  /** One that waits for the person is ended after this, and is taken up again with the answer. */
  idleMs: 10 * MINUTE,
  /** Another program can have made ready what was missing. */
  againMs: 5_000,
};

const on = ({ repository, session }: StopInput): Thing => ({
  repository,
  what: 'session',
  id: session satisfies Id,
});

/** The start and the stop of a session, as acts of the journal. */
export function sessionKinds(box: Box, limits = LIMITS): SessionKinds {
  return {
    start: {
      name: 'start session',
      on,
      async do(input, act) {
        const { repository, session, model, skill, material, files, isNew } = input;
        const does = input.does ?? 'interview';
        // What a run before this one left. Two containers of one session cannot be there together:
        // they would have the same name.
        await box.end(session);
        const first = Promise.withResolvers<boolean>();
        const live: Live = {
          repository,
          led: box.start({ repository, session, act }, (said) => {
            if (said.is === 'ready') first.resolve(true);
            if (said.is === 'refused') first.resolve(false);
            live.hear(said);
          }),
          hear: (said) => input.onSaid?.(said),
          isOver: false,
        };
        void live.led.ended.then(() => {
          live.isOver = true;
          first.resolve(false);
          live.hear({ is: 'ended', how: 'unexpected' });
        });
        const late = setTimeout(first.resolve, limits.readyMs, false);
        const resume = files === undefined && isNew !== true;
        live.led.tell({ do: 'begin', session, does, resume, model, skill, material });
        const isReady = await first.promise;
        clearTimeout(late);
        if (!isReady) {
          live.led.leave();
          return { outcome: 'failed', reason: 'refused' };
        }
        input.onLed(live);
        return { outcome: 'done', found: { session } };
      },
      // Its container is there until the program takes it away, also once it has ended.
      ask: async ({ act }) => ({ happened: (await box.list()).some((one) => one.act === act) }),
    },
    stop: {
      name: 'stop session',
      on,
      async do({ session }) {
        await box.end(session);
        return { outcome: 'done' };
      },
      ask: async ({ on: { id } }) => ({
        happened: (await box.list()).every(({ session }) => session !== id),
      }),
    },
  };
}

export function createSessions(options: {
  readonly box: Box;
  readonly kinds: SessionKinds;
  readonly acts: Acts;
  /** The one of the app, in which Claude speaks to the person. Asked at each turn. */
  readonly language: () => Language;
  readonly limits?: typeof LIMITS;
}): Sessions {
  const { box, kinds, acts, language, limits = LIMITS } = options;
  let environment: Closed = 'not known';
  let stopped = false;
  let looking: Promise<void> | undefined;
  const live = new Map<string, Live>();
  const idle = new Map<string, NodeJS.Timeout>();
  /** One session at a time: they share one sign-in, which each start empties of the rest. */
  let place: Promise<unknown> = Promise.resolve();

  function inPlace<T>(work: () => Promise<T>): Promise<T> {
    const done = place.then(work);
    place = done.catch(() => undefined);
    return done;
  }

  // A function, so that each wait is followed by a fresh look.
  const isStopped = () => stopped;

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms).unref();
    });

  async function lookNow(): Promise<Closed> {
    if (!(await box.canRun())) return 'no containers';
    if (!(await box.isPrepared())) {
      return (await box.wasPrepared()) ? 'made for another' : 'not prepared';
    }
    return (await box.isSignedIn()) ? 'ready' : 'signed out';
  }

  const isBusy = () => environment === 'preparing' || environment === 'signing in';

  /** In the one place only: looking for the sign-in empties its volume of the rest. */
  function lookInPlace(): Promise<void> {
    if (isBusy()) return Promise.resolve();
    looking ??= lookNow()
      .catch((): Closed => 'unexpected')
      .then((found) => {
        if (!isBusy()) environment = found;
        looking = undefined;
      });
    return looking;
  }

  const look = () => inPlace(() => (live.size > 0 ? Promise.resolve() : lookInPlace()));

  function endIdle(session: string): void {
    clearTimeout(idle.get(session));
    idle.delete(session);
  }

  /** As an act: it is asked again until the session is known to have no process. */
  async function endForSure(thing: StopInput): Promise<void> {
    endIdle(thing.session);
    live.get(thing.session)?.led.leave();
    live.delete(thing.session);
    while (!stopped) {
      const ran = await acts.run(kinds.stop, thing);
      if (ran.begun ? ran.ended !== 'open' : ran.why !== 'busy') return;
      await wait(limits.againMs);
    }
  }

  /** Whether none but this session can be using the sign-in. */
  async function endOthers(session?: string): Promise<boolean> {
    const ending = [...live].flatMap(([id, { repository }]) =>
      id === session ? [] : [endForSure({ repository, session: id })],
    );
    return Promise.race([
      Promise.all(ending).then(() => true),
      wait(limits.readyMs).then(() => false),
    ]);
  }

  async function sweep(): Promise<void> {
    if (!(await box.canRun())) return;
    for (const one of await box.list()) if (!live.has(one.session)) await endForSure(one);
  }

  async function startOrGoOn(turn: Turn): Promise<Live | Turned> {
    const { session, files } = turn;
    endIdle(session);
    if (!(await endOthers(files ? undefined : session))) return { how: 'unexpected' };
    const there = live.get(session);
    if (there && !there.isOver) return there;

    if (environment !== 'ready') await lookInPlace();
    if (environment !== 'ready') return { how: 'not ready' };
    const material = await turn.material();
    if (files) {
      await box.end(session);
      if (!(await box.fill(session, await files()))) return { how: 'not filled' };
      await turn.onFilled?.();
    }
    if (turn.isMeant?.() === false) return { how: 'stopped' };
    let found: Live | undefined;
    let why: Turned['how'] = 'unexpected';
    const input: StartInput = {
      ...turn,
      material,
      onSaid: (said) => {
        if (said.is === 'ended' && why === 'unexpected') why = said.how;
        if (said.is === 'refused' && said.why === 'no skill') why = 'no skill';
      },
      onLed: (led) => (found = led),
    };
    const until = performance.now() + limits.readyMs;
    let ran = await acts.run(kinds.start, input);
    // A program that was killed had begun it: that it did not happen is known only after a while.
    while (!ran.begun && ran.why === 'busy' && performance.now() < until) {
      await wait(limits.againMs);
      if (isStopped() || turn.isMeant?.() === false) return { how: 'stopped' };
      ran = await acts.run(kinds.start, input);
    }
    if (found) live.set(session, found);
    if (!ran.begun) return { how: ran.why === 'busy' ? 'unexpected' : 'not written' };
    return found ?? { how: why };
  }

  async function work(turn: Turn): Promise<Turned> {
    if (isStopped() || turn.isMeant?.() === false) return { how: 'stopped' };
    turn.onWork?.();
    const one = await startOrGoOn(turn);
    if (isStopped()) return { how: 'stopped' };
    if ('how' in one) return one;
    await turn.onReady?.();
    // It was stopped while it started: nobody would say how it ended.
    if (one.isOver || turn.isMeant?.() === false) return { how: 'stopped' };

    const over = Promise.withResolvers<Turned>();
    const late = setTimeout(() => {
      over.resolve({ how: 'too long' });
    }, turn.limitMs ?? limits.turnMs);
    one.hear = (said) => {
      turn.onSaid?.(said);
      if (said.is !== 'ended') return;
      const { how, until } = said;
      over.resolve({ how, ...(until === undefined ? {} : { until }) });
    };
    // The text of a pull request is for GitHub, in the language of the repository.
    const spoken = turn.does === 'text' ? {} : { language: language() };
    one.led.tell({ do: 'say', text: turn.text, ...spoken });
    const turned = await over.promise;
    clearTimeout(late);
    one.hear = () => undefined;
    // The program is closing: it is taken up again at the next start.
    if (isStopped()) return { how: 'stopped' };
    if (turned.how === 'signed out') environment = 'signed out';
    if (turned.how === 'done') {
      const end = () =>
        void inPlace(async () => {
          // Or a turn came first, and it is not waiting any more.
          if (idle.get(turn.session) === timer) await endForSure(turn);
        });
      const timer = setTimeout(end, limits.idleMs).unref();
      idle.set(turn.session, timer);
    }
    return turned;
  }

  return {
    environment: () => environment,
    sweep: () => inPlace(() => sweep().catch(() => undefined)),
    endSignIn: () => inPlace(() => box.endSignIn().catch(() => undefined)),
    look,
    prepare() {
      if (isBusy()) return;
      environment = 'preparing';
      void box
        .prepare()
        .catch(() => false)
        .then((isMade) => {
          environment = isMade ? 'not known' : 'preparing failed';
          if (isMade) void look();
        });
    },
    signIn() {
      if (isBusy()) return;
      environment = 'signing in';
      void inPlace(async () => {
        if (await endOthers()) await box.signIn().catch(() => undefined);
        environment = 'not known';
        await lookInPlace();
      });
    },
    turn(turn) {
      const told = Promise.withResolvers<Turned>();
      void inPlace(async () => {
        const turned = await work(turn).catch((): Turned => ({
          how: isStopped() ? 'stopped' : 'unexpected',
        }));
        told.resolve(turned);
        // It is told at once, but its place is free only when it is known to have ended.
        if (turned.how !== 'done' && live.has(turn.session)) await endForSure(turn);
      });
      return told.promise;
    },
    async end(thing) {
      live.get(thing.session)?.led.leave();
      // In its place, or it could take away the container of a turn that came after.
      await inPlace(async () => {
        if (live.has(thing.session)) await endForSure(thing);
      });
    },
    async forget(thing) {
      await endForSure(thing);
      // Its files can be on their way there.
      await inPlace(() => box.forget(thing.session));
    },
    forgetLost: (begins) => inPlace(() => box.forgetAll(begins)),
    stop(cleared) {
      stopped = true;
      for (const session of [...idle.keys()]) endIdle(session);
      if (!cleared) box.close();
      else
        void cleared.then(() => {
          box.close();
        });
    },
  };
}
