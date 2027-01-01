import type { FromLead, ToLead } from '@monster-oven/core';
import { vi } from 'vitest';
import type { Box, Boxed, Led } from '../box.ts';
import type { TrialBox } from '../trial-box.ts';

/** One container of the made-up box. */
export interface PretendRun {
  readonly what: Boxed;
  readonly told: readonly ToLead[];
  readonly says: (said: FromLead) => void;
  /** Its program ends. Its container stays until it is taken away. */
  readonly ends: () => void;
  readonly runs: () => boolean;
}

const GREEN = { is: 'green', printed: 'made-up' } as const;

/** A closed environment for the tests of the engine, with nothing in it. */
export function pretendBox() {
  const runs: PretendRun[] = [];
  const there = new Map<string, Boxed>();
  /** What the program in the container does with what it is told. */
  const settings: {
    answer: (told: ToLead, run: PretendRun) => void;
    signedIn: boolean;
    prepared: boolean;
  } = {
    answer: ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
      else run.says({ is: 'ended', how: 'done' });
    },
    signedIn: true,
    prepared: true,
  };

  const box = {
    canRun: vi.fn<Box['canRun']>(() => Promise.resolve(true)),
    isPrepared: vi.fn<Box['isPrepared']>(() => Promise.resolve(settings.prepared)),
    prepare: vi.fn<Box['prepare']>(() => {
      settings.prepared = true;
      return Promise.resolve(true);
    }),
    isSignedIn: vi.fn<Box['isSignedIn']>(() => Promise.resolve(settings.signedIn)),
    signIn: vi.fn<Box['signIn']>(() => {
      settings.signedIn = true;
      return Promise.resolve();
    }),
    endSignIn: vi.fn<Box['endSignIn']>(() => Promise.resolve()),
    fill: vi.fn<Box['fill']>(() => Promise.resolve(true)),
    start: vi.fn<Box['start']>((what, hear): Led => {
      if (there.has(what.session)) throw new Error('two containers of one session');
      there.set(what.session, what);
      const ended = Promise.withResolvers<undefined>();
      const told: ToLead[] = [];
      let isOver = false;
      const run: PretendRun = {
        what,
        told,
        says: (said) => {
          if (!isOver) hear(said);
        },
        ends: () => {
          isOver = true;
          ended.resolve(undefined);
        },
        runs: () => !isOver,
      };
      runs.push(run);
      return {
        tell: (one) => {
          told.push(one);
          queueMicrotask(() => {
            settings.answer(one, run);
          });
        },
        leave: run.ends,
        ended: ended.promise,
      };
    }),
    list: vi.fn<Box['list']>(() => Promise.resolve([...there.values()])),
    end: vi.fn<Box['end']>((session) => {
      for (const run of runs) if (run.what.session === session) run.ends();
      there.delete(session);
      return Promise.resolve();
    }),
    forget: vi.fn<Box['forget']>(() => Promise.resolve()),
    trials: {
      copy: vi.fn<TrialBox['copy']>(() => Promise.resolve('copied')),
      packages: vi.fn<TrialBox['packages']>(() => Promise.resolve(GREEN)),
      check: vi.fn<TrialBox['check']>(() => Promise.resolve(GREEN)),
      left: vi.fn<TrialBox['left']>(() => Promise.resolve([])),
      takeAway: vi.fn<TrialBox['takeAway']>(() => Promise.resolve()),
    },
    close: vi.fn<Box['close']>(() => {
      for (const run of runs) run.ends();
    }),
  } satisfies Box;
  return { box, runs, there, settings };
}
