import type { Begin, Decision, End, Entry, Kinds, Said, Thing } from '@monster-oven/core';

export const kinds: Kinds = {
  acts: new Set(['first', 'second']),
  decisions: new Map([['yes', ['commit']]]),
};

/** A made-up id: the same number gives the same one. */
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const COMMIT = 'a1'.repeat(20);
export const thing = (n = 7): Thing => ({ repository: 1234567, what: 'pull', id: n });

export const begin = (n: number, on = thing()): Begin => ({
  entry: 'begin',
  act: id(n),
  kind: 'first',
  on,
});
export const end = (n: number): End => ({
  entry: 'end',
  act: id(n),
  outcome: 'done',
  by: 'program',
});
export const yes = (n: number, on = thing()): Decision => ({
  entry: 'decision',
  decision: id(n),
  kind: 'yes',
  on,
  commit: COMMIT,
});

export const at = (said: Said, time = '2026-12-31T14:00:00.000Z'): Entry => ({
  v: 1,
  at: time,
  ...said,
});
