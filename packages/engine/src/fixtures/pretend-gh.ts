import { vi } from 'vitest';
import type { Call } from '../calls.ts';
import { GhFailure, type Answer, type Gh } from '../gh.ts';
import { namesOf, nothing, type Replies } from './made-up-github.ts';

/** `gh` for the tests of the engine: what it says can change, and can be a failure for every call. */
export function pretendGh(first: Replies = {}) {
  let replies: Replies | GhFailure = first;
  const ask = vi.fn(async (call: Call): Promise<Answer> => {
    await Promise.resolve();
    if (replies instanceof GhFailure) throw replies;
    const all: Replies = replies;
    const name = namesOf(call.args, call.input).find((one) => Object.hasOwn(all, one));
    const reply = (name === undefined ? undefined : all[name]) ?? nothing(call.args);
    return {
      status: reply.status ?? 200,
      headers: new Map(Object.entries(reply.headers ?? {})),
      body: structuredClone(reply.body),
    };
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
