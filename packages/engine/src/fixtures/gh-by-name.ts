import { vi } from 'vitest';
import type { Call } from '../calls.ts';
import { GhFailure, type Answer, type Gh } from '../gh.ts';

type Reply = { readonly status?: number; readonly body: unknown } | GhFailure;

type Says = Reply | ((call: Call) => Reply | Promise<Reply>);

/** `gh` for the tests of one part of the engine: each call answers by its name. */
export function ghByName() {
  const replies = new Map<string, Says>();
  const asked: Call[] = [];
  return {
    asked,
    says: (name: string, reply: Says) => {
      replies.set(name, reply);
    },
    ask: async (call: Call): Promise<Answer> => {
      await Promise.resolve();
      asked.push(call);
      const known = replies.get(call.name) ?? new GhFailure('unexpected');
      const reply = typeof known === 'function' ? await known(call) : known;
      if (reply instanceof GhFailure) throw reply;
      return { status: reply.status ?? 200, headers: new Map(), body: structuredClone(reply.body) };
    },
    fetch: vi.fn<Gh['fetch']>(() => Promise.resolve(Buffer.from('made-up'))),
    close: vi.fn<Gh['close']>(),
  } satisfies Gh & Record<string, unknown>;
}
