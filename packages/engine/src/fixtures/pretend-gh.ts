import { vi } from 'vitest';
import type { Call } from '../calls.ts';
import { GhFailure, type Answer, type Gh } from '../gh.ts';
import type { Replies } from './made-up-github.ts';
import { pretendAsk } from './pretend-ask.ts';

/** `gh` for the tests of the engine: what it says can change, and can be a failure for every call. */
export function pretendGh(first: Replies = {}) {
  let replies: Replies | GhFailure = first;
  const ask = vi.fn(async (call: Call): Promise<Answer> => {
    await Promise.resolve();
    if (replies instanceof GhFailure) throw replies;
    return pretendAsk(replies)(call);
  });
  return {
    ask,
    fetch: vi.fn<Gh['fetch']>(() => Promise.resolve(Buffer.from('made-up'))),
    close: vi.fn<Gh['close']>(),
    says: (next: Replies | GhFailure) => {
      replies = next;
    },
  };
}
