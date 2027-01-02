import type { IdeaState, RunState, Unsent } from '@monster-oven/core';

/** Apart from what is written of a change of the same work. */
export const hintPlace = (run: string): string => `hint ${run}`;

/**
 * Gives the engine what the person writes, as they write it, so that a window that is closed loses
 * none of it. One at a time for each place: while one is on its way only the last one waits.
 */
export function createKeeper() {
  const last = new Map<string, unknown>();
  const waiting = new Map<string, () => Promise<unknown>>();
  const busy = new Set<string>();

  async function sendAll(place: string): Promise<void> {
    if (busy.has(place)) return;
    busy.add(place);
    for (let send = waiting.get(place); send; send = waiting.get(place)) {
      waiting.delete(place);
      await send().catch(() => undefined);
    }
    busy.delete(place);
  }

  return {
    keep<T>(place: string, what: T, send: (what: T) => Promise<unknown>): void {
      last.set(place, what);
      waiting.set(place, () => send(what));
      void sendAll(place);
    },
    /** It was for what has ended: what the engine says holds. */
    forget(place: string): void {
      last.delete(place);
    },
    /** What is written of a change of this work. */
    writtenOf({ id, asked = [], unsent = '' }: RunState): string {
      const written = last.get(id) as { at: number; text: string } | undefined;
      return written?.at === asked.length ? written.text : unsent;
    },
    hintOf: ({ id, hint = '' }: RunState): string =>
      (last.get(hintPlace(id)) as string | undefined) ?? hint,
    /** For what the idea shows now. The state can be older than what was just written. */
    unsentOf({ now, unsent }: IdeaState): Unsent | undefined {
      const at = now.is === 'question' ? now.question.id : now.is === 'to read' && now.proposal.id;
      if (at === false) return undefined;
      const written = last.get(at) as Unsent | undefined;
      return written ?? (unsent?.at === at ? unsent : undefined);
    },
  };
}
