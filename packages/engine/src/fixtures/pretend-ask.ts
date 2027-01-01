import type { Gh } from '../gh.ts';
import { namesOf, nothing, type Replies } from './made-up-github.ts';

/** What a made-up GitHub answers. With no Vitest, for a program of its own. */
export const pretendAsk =
  (replies: Replies): Gh['ask'] =>
  async ({ args, input }) => {
    await Promise.resolve();
    const name = namesOf(args, input).find((one) => Object.hasOwn(replies, one));
    const reply = (name === undefined ? undefined : replies[name]) ?? nothing(args);
    return {
      status: reply.status ?? 200,
      headers: new Map(Object.entries(reply.headers ?? {})),
      body: structuredClone(reply.body),
    };
  };
