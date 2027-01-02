import { SEND_STEPS, type Said } from '@monster-oven/core';
import { ACTS, SEND_CHANGE } from '../sending.ts';

export const PULL = 300;

/** The journal has it that this program has opened it. */
export const openedByUs = (): readonly Said[] => {
  const decision = '00000000-0000-4000-8000-0000000000a1';
  const on = { repository: 7, what: 'task', id: decision } as const;
  return [
    { entry: 'decision', decision, kind: SEND_CHANGE, on, text: 'a'.repeat(64) },
    ...SEND_STEPS.flatMap((step, at): readonly Said[] => {
      const act = `00000000-0000-4000-8000-00000000000${String(at)}`;
      const isLast = step === 'pull' && { found: { pull: PULL } };
      return [
        { entry: 'begin', act, kind: ACTS[step], on, for: decision },
        { entry: 'end', act, outcome: 'done', by: 'program', ...isLast },
      ];
    }),
  ];
};
