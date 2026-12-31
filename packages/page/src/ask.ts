import type { Choices, Failure, Looked, Refused } from '@monster-oven/core';
import type { Mine } from './choose-repository.tsx';
import type { Problem } from './words.ts';

export type Answer<T> = { readonly value: T } | { readonly problem: Problem };

/** The window adds the secret: the page never holds it. */
async function ask<T>(path: string, body?: object): Promise<Answer<T>> {
  try {
    const sent = body && { method: 'POST', body: JSON.stringify(body) };
    const response = await fetch(path, sent);
    if (response.status === 204) return { value: undefined as T };
    const answer: unknown = await response.json();
    if (response.ok) return { value: answer as T };
    const { failure, refused } = answer as { failure?: Failure; refused?: Refused };
    if (failure) return { problem: failure };
    return { problem: { kind: refused ?? 'broken' } };
  } catch {
    return { problem: { kind: 'broken' } };
  }
}

export const askMine = () => ask<Mine>('/api/mine');

export const look = (id: number, base?: string) =>
  ask<Looked>('/api/look', { id, ...(base === undefined ? {} : { base }) });

export const confirm = (what: {
  readonly id: number;
  readonly seen: string;
  readonly choices: Choices;
}) => ask<undefined>('/api/confirm', what);

export const remove = (id: number) => ask<undefined>('/api/remove', { id });

export const setJournalAside = () => ask<undefined>('/api/journal/set-aside', {});

export const retryJournal = () => ask<undefined>('/api/journal/retry', {});
