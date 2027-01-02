import type { FromLead, ToLead } from '@monster-oven/core';
import { vi } from 'vitest';
import type { Box, Boxed, Led } from '../box.ts';
import type { IssueBox } from '../trial-box.ts';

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
    /** For another version. */
    wasPrepared: boolean;
  } = {
    answer: ({ do: what }, run) => {
      if (what === 'begin') run.says({ is: 'ready' });
      else run.says({ is: 'ended', how: 'done' });
    },
    signedIn: true,
    prepared: true,
    wasPrepared: false,
  };

  /** The same for a trial and for an issue. */
  const copies = () => ({
    copy: vi.fn<IssueBox['copy']>(() => Promise.resolve('copied')),
    packages: vi.fn<IssueBox['packages']>(() => Promise.resolve(GREEN)),
    check: vi.fn<IssueBox['check']>(() => Promise.resolve(GREEN)),
    left: vi.fn<IssueBox['left']>(() => Promise.resolve([])),
    takeAway: vi.fn<IssueBox['takeAway']>(() => Promise.resolve()),
  });
  const box = {
    canRun: vi.fn<Box['canRun']>(() => Promise.resolve(true)),
    isPrepared: vi.fn<Box['isPrepared']>(() => Promise.resolve(settings.prepared)),
    wasPrepared: vi.fn<Box['wasPrepared']>(() => Promise.resolve(settings.wasPrepared)),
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
    forgetAll: vi.fn<Box['forgetAll']>(() => Promise.resolve()),
    trials: copies(),
    issues: {
      ...copies(),
      end: vi.fn<IssueBox['end']>(() => Promise.resolve()),
      between: vi.fn<IssueBox['between']>(() => Promise.resolve([])),
      bring: vi.fn<IssueBox['bring']>(() =>
        Promise.resolve({ tree: 'a'.repeat(40), files: [], conflicts: [] }),
      ),
      hand: vi.fn<IssueBox['hand']>(() => Promise.resolve(true)),
      only: vi.fn<IssueBox['only']>(() => Promise.resolve('a'.repeat(40))),
      keep: vi.fn<IssueBox['keep']>(() => Promise.resolve('a'.repeat(40))),
      keepPackages: vi.fn<IssueBox['keepPackages']>(() => Promise.resolve()),
      read: vi.fn<IssueBox['read']>(() => Promise.resolve({ tree: 'a'.repeat(40), files: [] })),
      put: vi.fn<IssueBox['put']>(() => Promise.resolve()),
      outgoing: vi.fn<IssueBox['outgoing']>(() => Promise.resolve({ base: '', objects: {} })),
    },
    close: vi.fn<Box['close']>(() => {
      for (const run of runs) run.ends();
    }),
  } satisfies Box;
  return { box, runs, there, settings };
}
