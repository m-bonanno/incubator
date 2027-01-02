import type { RunTrouble } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';

/** What a base has become since the commit from which a work began. It fails as GitHub does. */
export async function baseSince(
  gh: Pick<Gh, 'ask'>,
  { repository, base, commit }: Record<'base' | 'commit', string> & { readonly repository: number },
): Promise<'same' | 'moved' | Extract<RunTrouble, { why: 'other now' }>> {
  const { status, body } = await gh.ask(calls.compare(repository, commit, `refs/heads/${base}`));
  if (status === 404) return { why: 'other now', than: 'base gone' };
  const { status: is } = (body ?? {}) as { status?: unknown };
  if (status === 200 && is === 'identical') return 'same';
  if (status === 200 && is === 'ahead') return 'moved';
  if (is !== 'behind' && is !== 'diverged') throw new GhFailure('unexpected');
  return { why: 'other now', than: 'history' };
}
